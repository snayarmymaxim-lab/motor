local E = require("./engine")
local roblox = require("@lune/roblox")
local process = require("@lune/process")
local V3, CF = roblox.Vector3, roblox.CFrame
local game = E.load("Backrooms.rbxl")
local Players, RS, RunService = game:GetService("Players"), game:GetService("ReplicatedStorage"), game:GetService("RunService")
local server = game:GetService("ServerScriptService").Server
local Config, Maze = E.require(RS.Shared.Config), E.require(RS.Shared.Maze)
local passed = 0
local function check(name, ok) if not ok then error("ПРОВАЛ: " .. name, 0) end passed += 1 print("ok  " .. name) end

-- лабиринты: всё достижимо, выход далеко
for seed = 1, if process.args[1] == "bot" then 1 else 300 do
	for n = 1, 5 do
		local s = Config.Floors[n]
		local m = Maze.generate(seed * 7919, s.size, s.loops)
		local count = 0
		for _ in m.dist do count += 1 end
		assert(count == s.size ^ 2, "недостижимые клетки")
		assert(m.dist[m.exit] >= s.size * 0.8, "выход слишком близко")
	end
end
check("1500 лабиринтов проходимы", true)

local p = E.new("Player"); p.Name = "Tester"
p.UserId = 7; p.DisplayName = "Tester"
p.Parent = Players
local pg = E.new("PlayerGui"); pg.Parent = p
Players.LocalPlayer = p
E.client = p
E.run(server.Main)
local Map, Brains, Data = E.require(server.Map), E.require(server.Brains), E.require(server.Data)
local parts = 0
for _, i in game:GetService("Workspace").Map:GetDescendants() do
	if i:IsA("BasePart") then
		parts += 1
		if i.CanCollide and i.Name ~= "Coin" and i.Position.X < 3000 then
			table.insert(E.boxes, { i.Position - i.Size / 2, i.Position + i.Size / 2 })
		end
	end
end
check("карта построена, деталей: " .. parts, parts > 1000 and parts < 9000)

E.run(game:GetService("StarterPlayer").StarterPlayerScripts.Client.Main)
local function step(n, dt)
	for _ = 1, n do
		E.advance(dt or 0.1)
		RunService.Heartbeat:Fire(dt or 0.1)
		RunService.RenderStepped:Fire(dt or 0.1)
		if E.render then E.spawn(E.render, dt or 0.1) end
	end
end
step(5)
check("клиент запустился", E.render ~= nil)
local d = Data.get(p)
local Action = RS.Action
local function say(...) Action:FireServer(...) end
local function heard(name) for i = #E.sent, 1, -1 do if E.sent[i][2] == name then return E.sent[i] end end return nil end
local function root() return p.Character.HumanoidRootPart end
local floors, f0folder = {}, nil
for _, mon in Brains.list do floors[mon.floor.n] = mon.floor end
local function park() -- убрать монстров, чтобы не мешали проверке
	for _, mon in Brains.list do mon.slipUntil = 1e9 end
end
local function free() for _, mon in Brains.list do mon.slipUntil = 0; mon.danceUntil = 0 end end

say("Play", { animal = "monkey", color = "gold", acc = "crown" })
step(20)
check("появился на 5 этаже обезьянкой", p:GetAttribute("Floor") == 5 and d.look.animal == "monkey")
check("неоплаченные вещи не надеваются", d.look.color == "pink" and d.look.acc == "none")
say("BuyRobux", "acc_crown"); say("Play", { animal = "pig", color = "pink", acc = "crown" })
step(2)
check("тестовая покупка короны в Studio", d.owned.acc_crown and d.look.acc == "crown")
E.studio = false
say("BuyRobux", "color_gold")
check("вне Studio бесплатно не выдаёт", not d.owned.color_gold)

park()
for i, c in floors[5].coins do root().CFrame = CF.new(c.part.Position); step(1); break end
check("монетка подобрана", d.coins == 1)
d.coins = 100
say("BuyCoins", "banana")
check("банан за монеты", d.coins == 85 and d.items.banana == 3)
say("BuyCoins", "loud"); check("в долг не продаёт", d.coins == 85 and not d.items.loud)
step(10)

-- банан против кота
local f5 = floors[5]
local cat; for _, mon in Brains.list do if mon.floor.n == 5 then cat = mon end end
local a = f5.maze.exit; local b = Maze.neighbors(f5.maze, a)[1]
step(40)
cat.pos = Map.center(f5, b); cat.slipUntil = 0; cat.danceUntil = 1e9
root().CFrame = CF.new(Map.center(f5, b) + V3.new(0, 1.6, 0))
say("Use", "banana", V3.new(1, 0, 0)); step(6)
local peel = game:GetService("Workspace").Bananas:GetChildren()[1]
check("банан лежит", peel ~= nil and d.items.banana == 2)
cat.pos = peel:GetPivot().Position; cat.danceUntil = 0
root().CFrame = CF.new(f5.spawn)
step(1)
check("кот поскользнулся", cat.node:GetAttribute("State") == "slip" or cat.slipUntil > E.clock)
root().CFrame = CF.new(cat.pos + V3.new(0, 1.6, 0)); cat.slipUntil = 0
d.items.heart = 1
say("Use", "heart"); step(2)
check("сердечко: танец", cat.node:GetAttribute("State") == "dance" and d.items.heart == 0)
cat.danceUntil = 0
d.items.invis = 1; say("Use", "invis"); step(5)
check("невидимку не ловят", heard("Death") == nil)
step(40)
check("потом ловят, возврат на старт", heard("Death") ~= nil and (root().Position - f5.spawn).Magnitude < 1)

-- каждый этаж: монстры ходят и не проходят сквозь стены
free()
for n = 5, 1, -1 do
	local fl = floors[n]
	check("сейчас этаж " .. n, p:GetAttribute("Floor") == n)
	free(); step(20)
	local last, seen = {}, {}
	for k = 1, if process.args[1] == "bot" then 1 else 600 do
		if k % 50 == 1 then root().CFrame = CF.new(Map.center(fl, math.random(#fl.maze.east)) + V3.new(0, 1.6, 0)) end
		step(1)
		for _, mon in Brains.list do
			if mon.floor.n == n then
				local c = Map.cellAt(fl, mon.pos)
				if last[mon] and last[mon] ~= c then assert(Maze.passable(fl.maze, last[mon], c), mon.kind .. " прошёл сквозь стену") end
				last[mon] = c
				seen[mon.kind .. ":" .. mon.node:GetAttribute("State")] = true
			end
		end
		if p:GetAttribute("Floor") ~= n then -- умер
			local st = p:GetAttribute("Floor"); assert(st == 5, "после смерти этаж " .. st)
			-- вернуться сюда честным путём
			park()
			while p:GetAttribute("Floor") > n do
				local q = floors[p:GetAttribute("Floor")]
				step(20); root().CFrame = CF.new(q.exit - V3.new(0, 20, 0)); step(1)
			end
			step(20); free()
		end
	end
	local list = {} for s in seen do table.insert(list, s) end table.sort(list)
	print("     состояния: " .. table.concat(list, ", "))
	park(); step(20)
	root().CFrame = CF.new(fl.exit - V3.new(0, 20, 0)); step(1)
end
check("прошёл 5 этажей, на воле", p:GetAttribute("Floor") == 0 and d.wins == 1 and heard("Win") ~= nil)

-- бот бежит к выходу напролом, ни от кого не уворачиваясь
local function resetTo(n)
	park()
	for _, i in f0folder:GetDescendants() do
		if p:GetAttribute("Floor") == 0 and i:IsA("ProximityPrompt") and i.ActionText == "Обратно в бекрумс" then i.Triggered:Fire(p) end
	end
	while p:GetAttribute("Floor") ~= n do
		local now = p:GetAttribute("Floor")
		step(20)
		root().CFrame = CF.new(floors[now].exit - V3.new(0, 20, 0)); step(1)
		if p:GetAttribute("Floor") == 0 then return resetTo(n) end
	end
	for _, mon in Brains.list do
		if mon.floor.n == n then
			repeat local c = math.random(#mon.floor.maze.east) mon.pos = Map.center(mon.floor, c) until mon.floor.maze.dist[c] >= mon.floor.maze.dist[mon.floor.maze.exit] * 0.4
		end
	end
	free()
end
if process.args[1] == "bot" then
	f0folder = floors[0].folder
	E.render = nil
	for _, n in { tonumber(process.args[2]) } do
		local fl, good, time = floors[n], 0, 0
		local runs = 40
		for _ = 1, runs do
			resetTo(n)
			local _, prev = Maze.flood(fl.maze, fl.maze.exit)
			local cell = fl.maze.start
			root().CFrame = CF.new(Map.center(fl, cell) + V3.new(0, 1.6, 0))
			while p:GetAttribute("Floor") == n do
				local goal = Map.center(fl, cell) + V3.new(0, 1.6, 0)
				local delta = goal - root().Position
				if delta.Magnitude < 2 then
					if cell == fl.maze.exit then good += 1 break end
					cell = prev[cell]
				else
					root().CFrame = CF.new(root().Position + delta.Unit * math.min(1.8, delta.Magnitude))
					local before = root().Position
					step(1); time += 0.1
					if (root().Position - before).Magnitude > 5 then break end
				end
			end
		end
		print(("этаж %d: бот дошёл %d из %d, путь %d клеток"):format(n, good, runs, fl.maze.dist[fl.maze.exit]))
	end
	process.exit(0)
end

-- воля
free(); step(50)
local f0 = floors[0]
local statue; for _, mon in Brains.list do if mon.floor.n == 0 and mon.kind == "cat" then statue = mon end end
root().CFrame = CF.new(statue.pos + V3.new(2, 1.6, 0)); step(5)
check("статуи не кусаются", p:GetAttribute("Floor") == 0)
for _, i in f0.folder:GetDescendants() do
	if i:IsA("ProximityPrompt") and i.ActionText:find("ОЖИВИТЬ") and (i.Parent.Position - statue.pos).Magnitude < 6 then i.Triggered:Fire(p) end
	if i:IsA("ProximityPrompt") and i.ActionText:find("Щёлкнуть") then i.Triggered:Fire(p) end
	if i:IsA("ProximityPrompt") and i.ActionText:find("Банан") then i.Triggered:Fire(p) end
end
check("бесплатный банан, щелбан", d.items.banana == 3 and statue.node:GetAttribute("Slaps") == 1)
step(35)
check("оживший кот поймал: на 5 этаж", p:GetAttribute("Floor") == 5 and heard("OfferUndo") ~= nil)

-- чек на отмену смерти
Config.Undo.id = 555
local receipt = { PlayerId = p.UserId, ProductId = 555, PurchaseId = "x1" }
say("Undo"); check("окно оплаты открылось", E.prompted == 555)
local MPS = game:GetService("MarketplaceService")
E.dbFails = true
local r1 = MPS.ProcessReceipt(receipt)
check("отмена смерти: снова на воле", p:GetAttribute("Floor") == 0)
check("сохранение упало: чек не закрыт", tostring(r1):find("NotProcessedYet"))
E.dbFails = false
local r2 = MPS.ProcessReceipt(receipt)
check("повтор чека: закрыт и не выдан дважды", tostring(r2):find("PurchaseGranted") and d.undo == 0)
Players.PlayerRemoving:Fire(p)
check("прогресс записан, замок снят", E.db.p7.data.wins == 1 and E.db.p7.lock == nil)
for _, w in E.warnings do print("предупреждение: " .. w) end
print(passed .. " проверок пройдено")
process.exit(0)
