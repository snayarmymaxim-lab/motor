-- Мозги монстров. Сервер двигает невидимую точку, клиенты рисуют модельку (атрибуты Pos/State/Kind).
local Shared = game:GetService("ReplicatedStorage"):WaitForChild("Shared")
local Config = require(Shared.Config)
local Maze = require(Shared.Maze)
local Map = require(script.Parent.Map)

local Brains = {}
Brains.list = {}
local CELL = Config.CellSize

-- target: { floor, pos, look, visible, key }
function Brains.add(kind: string, floor, cell: number, parent: Instance)
	local node = Instance.new("Configuration")
	node.Name = kind
	local mon = {
		kind = kind, floor = floor, node = node, home = cell, pos = Map.center(floor, cell),
		frozen = floor.n == 0, -- на воле стоят как статуи
		slipUntil = 0, danceUntil = 0, aliveUntil = 0, restUntil = 0, rushUntil = 0, wander = nil :: number?,
	}
	node:SetAttribute("Kind", kind)
	node:SetAttribute("Floor", floor.n)
	node:SetAttribute("Pos", mon.pos)
	node:SetAttribute("State", if mon.frozen then "frozen" else "wander")
	node:SetAttribute("Slaps", 0)
	node.Parent = parent
	table.insert(Brains.list, mon)
	return mon
end

function Brains.dance(floorN: number, pos: Vector3, radius: number, untilTime: number): number
	local count = 0
	for _, mon in Brains.list do
		if mon.floor.n == floorN and (mon.pos - pos).Magnitude <= radius then
			mon.danceUntil = untilTime
			count += 1
		end
	end
	return count
end

function Brains.slip(floorN: number, pos: Vector3, radius: number, untilTime: number): boolean
	for _, mon in Brains.list do
		if mon.floor.n == floorN and mon.slipUntil < untilTime - 4 and ((mon.pos - pos) * Vector3.new(1, 0, 1)).Magnitude <= radius then
			mon.slipUntil = untilTime
			return true
		end
	end
	return false
end

local function moveTo(mon, goal: Vector3, dist: number)
	local delta = (goal - mon.pos) * Vector3.new(1, 0, 1)
	if delta.Magnitude <= dist then
		mon.pos += delta
	else
		mon.pos += delta.Unit * dist
	end
end

local function walk(mon, cell: number, prev, toCell: number, toPos: Vector3, dist: number)
	if toCell == cell or Maze.passable(mon.floor.maze, cell, toCell) then
		moveTo(mon, toPos, dist)
	else
		moveTo(mon, Map.center(mon.floor, Maze.firstStep(prev, cell, toCell)), dist)
	end
end

local function stared(mon, targets): boolean
	for _, t in targets do
		local delta = (mon.pos - t.pos) * Vector3.new(1, 0, 1)
		if t.floor == mon.floor.n and delta.Magnitude < 100 and delta.Magnitude > 0.1 then
			local look = t.look * Vector3.new(1, 0, 1)
			if look.Magnitude > 0.01 and look.Unit:Dot(delta.Unit) > 0.55 and Brains.sees(mon.pos + Vector3.new(0, 7, 0), t.pos + Vector3.new(0, 2, 0)) then
				return true
			end
		end
	end
	return false
end

-- подменяется в Main: проверка лучом, что между точками нет стены
function Brains.sees(_a: Vector3, _b: Vector3): boolean
	return true
end

local function think(mon, dt: number, now: number, targets, caught): string
	if mon.frozen then
		return "frozen"
	elseif now < mon.slipUntil then
		return "slip"
	elseif now < mon.danceUntil then
		return "dance"
	end
	local info, floor, maze = Config.Monsters[mon.kind], mon.floor, mon.floor.maze
	local power = if floor.n > 0 then Config.Floors[floor.n].speed else 0.95
	local sees = info.sees * (if floor.n > 0 then Config.Floors[floor.n].sees else 1)
	local cell = Map.cellAt(floor, mon.pos)
	local dist, prev = Maze.flood(maze, cell)

	local best, bestCell, bestDist = nil, 0, sees + 1
	for _, t in targets do
		if t.floor == floor.n and t.visible then
			local c = Map.cellAt(floor, t.pos)
			if c ~= maze.start and dist[c] and dist[c] < bestDist then
				best, bestCell, bestDist = t, c, dist[c]
			end
		end
	end

	if best then
		local flat = (best.pos - mon.pos) * Vector3.new(1, 0, 1)
		if flat.Magnitude <= info.reach and math.abs(best.pos.Y - mon.pos.Y) < 9 and (bestCell == cell or Maze.passable(maze, cell, bestCell)) then
			caught[best.key] = mon.kind
		end
		if mon.kind == "starer" then
			if stared(mon, targets) then
				return "stare"
			end
		elseif mon.kind == "goose" then
			-- гусь разгоняется, только если видит тебя по прямой, потом устаёт
			if now < mon.restUntil then
				return "rest"
			end
			if now >= mon.rushUntil then
				if mon.rushUntil > 0 then
					mon.rushUntil = 0
					mon.restUntil = now + 2
					return "rest"
				elseif Maze.corridor(maze, cell, bestCell) then
					mon.rushUntil = now + 2.6
				end
			end
			if mon.rushUntil == 0 then
				walk(mon, cell, prev, bestCell, best.pos, info.speed * power * dt)
				return "wander"
			end
		end
		mon.wander = nil
		walk(mon, cell, prev, bestCell, best.pos, info.chase * power * dt)
		return "chase"
	end

	mon.rushUntil = 0
	if not mon.wander or mon.wander == cell then
		local pick = math.random(maze.size * maze.size)
		if pick ~= maze.start and (dist[pick] or math.huge) < 12 then
			mon.wander = pick
		end
		return "wander"
	end
	walk(mon, cell, prev, mon.wander, Map.center(floor, mon.wander), info.speed * power * dt)
	return "wander"
end

-- Возвращает { [key игрока] = вид монстра, который поймал }
function Brains.step(dt: number, now: number, targets): { [any]: string }
	local caught, busy = {}, {}
	for _, t in targets do
		busy[t.floor] = true
	end
	for _, mon in Brains.list do
		if mon.aliveUntil > 0 and now > mon.aliveUntil then -- оживший на воле снова застывает
			mon.aliveUntil = 0
			mon.frozen = true
			mon.pos = Map.center(mon.floor, mon.home)
		end
		if busy[mon.floor.n] then
			local state = think(mon, dt, now, targets, caught)
			mon.node:SetAttribute("State", state)
			mon.node:SetAttribute("Pos", mon.pos)
		end
	end
	return caught
end

Brains.CELL = CELL
return Brains
