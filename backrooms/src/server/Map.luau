-- Строит 5 этажей и волю. Каждый запуск сервера лабиринты новые.
local Shared = game:GetService("ReplicatedStorage"):WaitForChild("Shared")
local Config = require(Shared.Config)
local Maze = require(Shared.Maze)

local Map = {}
local CELL, WALL = Config.CellSize, Config.WallHeight
local HOLE = 10 -- размер дыры-выхода
local v3, cf = Vector3.new, CFrame.new

export type Floor = {
	n: number, maze: any, origin: Vector3, spawn: Vector3, exit: Vector3?,
	coins: { [number]: { part: BasePart, back: number } }, scares: { [number]: boolean }, folder: Folder,
}

local function block(parent, size, pos, color, material: Enum.Material?): Part
	local p = Instance.new("Part")
	p.Anchored = true
	p.Size = size
	p.CFrame = cf(pos)
	p.Color = color
	p.Material = material or Enum.Material.SmoothPlastic
	p.TopSurface = Enum.SurfaceType.Smooth
	p.BottomSurface = Enum.SurfaceType.Smooth
	p.CastShadow = false
	p.Parent = parent
	return p
end

function Map.center(floor, i: number): Vector3
	local x, z = Maze.coords(floor.maze, i)
	return floor.origin + v3((x - 0.5) * CELL, 0, (z - 0.5) * CELL)
end

function Map.cellAt(floor, pos: Vector3): number
	local size, rel = floor.maze.size, pos - floor.origin
	return Maze.index(floor.maze, math.clamp(rel.X // CELL + 1, 1, size), math.clamp(rel.Z // CELL + 1, 1, size))
end

local function sign(parent, size, at: CFrame, text, color)
	local p = block(parent, size, at.Position, Color3.fromRGB(240, 235, 215))
	p.CFrame = at
	p.CanCollide = false
	local gui = Instance.new("SurfaceGui")
	gui.Face = Enum.NormalId.Front
	gui.SizingMode = Enum.SurfaceGuiSizingMode.PixelsPerStud
	gui.PixelsPerStud = 40
	local label = Instance.new("TextLabel")
	label.Size = UDim2.fromScale(1, 1)
	label.BackgroundTransparency = 1
	label.Font = Enum.Font.GothamBold
	label.TextColor3 = color
	label.TextScaled = true
	label.Text = text
	label.Parent = gui
	gui.Parent = p
	return p
end

local function glow(parent, color, range, brightness)
	local light = Instance.new("PointLight")
	light.Color = color
	light.Range = range
	light.Brightness = brightness
	light.Parent = parent
end

-- Стены вдоль одной линии склеиваются в одну длинную деталь
local function walls(folder, floor, style)
	local m, o = floor.maze, floor.origin
	local size = m.size
	local function run(horizontal, line, from, to)
		local len = (to - from + 1) * CELL + 1
		local mid, across = ((from + to) / 2 - 0.5) * CELL, line * CELL
		local pos = if horizontal then v3(mid, WALL / 2, across) else v3(across, WALL / 2, mid)
		block(folder, if horizontal then v3(len, WALL, 1) else v3(1, WALL, len), o + pos, style.wall, Enum.Material.Fabric)
	end
	for _, horizontal in { true, false } do
		for line = 0, size do
			local from = nil
			for k = 1, size + 1 do
				local solid = false
				if k <= size then
					if line == 0 or line == size then
						solid = true
					elseif horizontal then
						solid = not m.south[Maze.index(m, k, line)]
					else
						solid = not m.east[Maze.index(m, line, k)]
					end
				end
				if solid and not from then
					from = k
				elseif not solid and from then
					run(horizontal, line, from, k - 1)
					from = nil
				end
			end
		end
	end
end

local function dungeon(parent, n, seed): Floor
	local style = Config.Floors[n]
	local folder = Instance.new("Folder")
	folder.Name = "Floor" .. n
	local m = Maze.generate(seed, style.size, style.loops)
	local floor: Floor = { n = n, maze = m, origin = v3(0, n * 120, 0), spawn = Vector3.zero, exit = nil, coins = {}, scares = {}, folder = folder }
	local o, width = floor.origin, style.size * CELL
	floor.spawn = Map.center(floor, m.start) + v3(0, 9, 0)
	local exit = Map.center(floor, m.exit)
	floor.exit = exit
	folder:SetAttribute("Exit", exit)
	folder:SetAttribute("Spawn", floor.spawn)

	-- пол из четырёх кусков вокруг дыры
	local ex, ez, h = exit.X - o.X, exit.Z - o.Z, HOLE / 2
	local function slab(x0, x1, z0, z1)
		block(folder, v3(x1 - x0, 1, z1 - z0), o + v3((x0 + x1) / 2, -0.5, (z0 + z1) / 2), style.floor, Enum.Material.Fabric)
	end
	slab(0, ex - h, 0, width)
	slab(ex + h, width, 0, width)
	slab(ex - h, ex + h, 0, ez - h)
	slab(ex - h, ex + h, ez + h, width)
	block(folder, v3(width, 1, width), o + v3(width / 2, WALL + 0.5, width / 2), style.ceiling)
	walls(folder, floor, style)

	-- шахта выхода со светящейся рамкой
	local green = Color3.fromRGB(70, 255, 120)
	for _, s in { -1, 1 } do
		block(folder, v3(HOLE + 2, 29, 1), exit + v3(0, -15.5, s * (h + 0.5)), Color3.new(0, 0, 0))
		block(folder, v3(1, 29, HOLE), exit + v3(s * (h + 0.5), -15.5, 0), Color3.new(0, 0, 0))
		block(folder, v3(HOLE + 1, 0.2, 0.5), exit + v3(0, 0.05, s * (h + 0.25)), green, Enum.Material.Neon)
		block(folder, v3(0.5, 0.2, HOLE), exit + v3(s * (h + 0.25), 0.05, 0), green, Enum.Material.Neon)
	end
	block(folder, v3(HOLE + 2, 1, HOLE + 2), exit + v3(0, -30.5, 0), Color3.new(0, 0, 0)) -- чёрное дно: туда не долетают
	local lamp = block(folder, v3(7, 0.4, 2), exit + v3(0, WALL - 0.3, 0), green, Enum.Material.Neon)
	glow(lamp, green, 26, 2)
	local bill = Instance.new("BillboardGui")
	bill.Size = UDim2.fromScale(8, 2.4)
	bill.StudsOffset = v3(0, -3, 0)
	bill.MaxDistance = 90
	local text = Instance.new("TextLabel")
	text.Size = UDim2.fromScale(1, 1)
	text.BackgroundTransparency = 1
	text.Font = Enum.Font.GothamBold
	text.TextScaled = true
	text.TextColor3 = green
	text.Text = "⬇ ВЫХОД ⬇"
	text.Parent = bill
	bill.Parent = lamp

	-- безопасный коврик на старте
	block(folder, v3(CELL - 3, 0.1, CELL - 3), Map.center(floor, m.start) + v3(0, 0.05, 0), Color3.fromRGB(90, 190, 255), Enum.Material.Neon).Transparency = 0.6

	local rnd = Maze.rng(seed + 77)
	for i = 1, style.size * style.size do
		local x, z = Maze.coords(m, i)
		local c = Map.center(floor, i)
		if (x + z) % 2 == 0 and i ~= m.exit then
			local panel = block(folder, v3(6, 0.2, 3), c + v3(0, WALL - 0.1, 0), style.light, Enum.Material.Neon)
			if x % 2 == 1 then
				glow(panel, style.light, 26, 1.1)
			end
		end
		if i ~= m.start and i ~= m.exit then
			if rnd(100) <= 38 then
				local coin = block(folder, v3(0.4, 2.2, 2.2), c + v3(rnd(7) - 4, 1.8, rnd(7) - 4), Color3.fromRGB(255, 205, 40), Enum.Material.Neon)
				coin.Shape = Enum.PartType.Cylinder
				coin.CanCollide = false
				coin.Name = "Coin"
				floor.coins[i] = { part = coin, back = 0 }
			end
			-- табличка на стене слева
			if x > 1 and not m.east[i - 1] and rnd(100) <= 9 then
				local at = CFrame.lookAt(c + v3(-CELL / 2 + 0.6, 8, 0), c + v3(0, 8, 0))
				sign(folder, v3(8, 2.4, 0.15), at, Config.Signs[rnd(#Config.Signs)], Color3.fromRGB(150, 30, 30))
			end
		end
	end
	-- места, где вылетает Выскакун
	local placed = 0
	while placed < style.scares do
		local i = rnd(style.size * style.size)
		if (m.dist[i] or 0) > 2 and i ~= m.exit and not floor.scares[i] then
			floor.scares[i] = true
			placed += 1
		end
	end
	folder.Parent = parent
	return floor
end

local function freedom(parent): Floor
	local folder = Instance.new("Folder")
	folder.Name = "Freedom"
	local size = Config.FreedomSize
	local width = size * CELL
	local o = v3(4000, 40, 0)
	local floor: Floor = { n = 0, maze = Maze.open(size), origin = o, spawn = o + v3(width / 2, 9, CELL * 1.5), exit = nil, coins = {}, scares = {}, folder = folder }
	floor.maze.start = Map.cellAt(floor, floor.spawn)
	local mid = width / 2

	block(folder, v3(width + 300, 2, width + 300), o + v3(mid, -1, mid), Color3.fromRGB(95, 185, 80), Enum.Material.Grass)
	block(folder, v3(12, 0.2, width - 20), o + v3(mid, 0.05, mid), Color3.fromRGB(225, 200, 150), Enum.Material.Sand)
	for _, s in { 0, width } do
		for _, size_pos in { { v3(width, 60, 1), v3(mid, 30, s) }, { v3(1, 60, width), v3(s, 30, mid) } } do
			local w = block(folder, size_pos[1], o + size_pos[2], Color3.new(1, 1, 1))
			w.Transparency = 1
		end
		block(folder, v3(width, 1, 0.6), o + v3(mid, 3, s), Color3.fromRGB(250, 250, 250))
		block(folder, v3(0.6, 1, width), o + v3(s, 3, mid), Color3.fromRGB(250, 250, 250))
		for k = 0, size do
			block(folder, v3(1, 4.5, 1), o + v3(k * CELL, 2.2, s), Color3.fromRGB(250, 250, 250))
			block(folder, v3(1, 4.5, 1), o + v3(s, 2.2, k * CELL), Color3.fromRGB(250, 250, 250))
		end
	end
	local rnd = Maze.rng(2024)
	for _ = 1, 26 do -- деревья за забором
		local a = rnd(628) / 100
		local r = width * 0.72 + rnd(30)
		local at = o + v3(mid + math.cos(a) * r, 0, mid + math.sin(a) * r)
		local tall = 10 + rnd(8)
		block(folder, v3(2.4, tall, 2.4), at + v3(0, tall / 2, 0), Color3.fromRGB(115, 80, 50), Enum.Material.Wood)
		local crown = block(folder, v3(13, 13, 13), at + v3(0, tall + 3, 0), Color3.fromRGB(70, 160 + rnd(40), 70), Enum.Material.Grass)
		crown.Shape = Enum.PartType.Ball
	end
	local arch = CFrame.lookAt(o + v3(mid, 17, CELL * 2.6), o + v3(mid, 17, 0))
	sign(folder, v3(34, 7, 1), arch, "ВОЛЯ! ТЫ ВЫБРАЛСЯ", Color3.fromRGB(230, 80, 40))
	for _, s in { -1, 1 } do
		block(folder, v3(1.5, 21, 1.5), o + v3(mid + s * 17, 10.5, CELL * 2.6), Color3.fromRGB(250, 250, 250))
	end
	folder.Parent = parent
	return floor
end

function Map.build(seed: number)
	local folder = Instance.new("Folder")
	folder.Name = "Map"
	folder.Parent = workspace
	local floors = { [0] = freedom(folder) }
	for n = 1, 5 do
		floors[n] = dungeon(folder, n, seed + n * 1000)
	end
	return floors, folder
end

Map.block = block
Map.Hole = HOLE
return Map
