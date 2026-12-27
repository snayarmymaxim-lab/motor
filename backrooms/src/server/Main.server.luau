local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local RunService = game:GetService("RunService")
local MarketplaceService = game:GetService("MarketplaceService")

local Shared = ReplicatedStorage:WaitForChild("Shared")
local Config = require(Shared.Config)
local Animals = require(Shared.Animals)
local Maze = require(Shared.Maze)
local Map = require(script.Parent.Map)
local Brains = require(script.Parent.Brains)
local Data = require(script.Parent.Data)

local function make(class: string, name: string, parent: Instance): any
	local i = Instance.new(class)
	i.Name = name
	i.Parent = parent
	return i
end

local Action: RemoteEvent = make("RemoteEvent", "Action", ReplicatedStorage) -- клиент -> сервер
local Fx: RemoteEvent = make("RemoteEvent", "Fx", ReplicatedStorage) -- сервер -> клиент
local Look: UnreliableRemoteEvent = make("UnreliableRemoteEvent", "Look", ReplicatedStorage) -- куда смотрит камера
local monsterFolder = make("Folder", "Monsters", ReplicatedStorage)
local trash = make("Folder", "Bananas", workspace)

local floors, mapFolder = Map.build(math.random(1, 1000000))
local rayParams = RaycastParams.new()
rayParams.FilterType = Enum.RaycastFilterType.Include
rayParams.FilterDescendantsInstances = { mapFolder }
Brains.sees = function(a, b)
	return workspace:Raycast(a, b - a, rayParams) == nil
end

local FLAT = Vector3.new(1, 0, 1)
local states: { [Player]: any } = {}
local bananas = {}
local lastLoud = 0

---------------------------------------------------------------- игрок

local function sync(player: Player)
	local data, st = Data.get(player), states[player]
	if not data or not st then return end
	player:SetAttribute("Coins", data.coins)
	st.statCoins.Value = data.coins
	st.statWins.Value = data.wins
	Fx:FireClient(player, "State", {
		coins = data.coins, items = data.items, owned = data.owned, look = data.look, undo = data.undo, wins = data.wins,
	})
end

local function notify(player: Player, text: string)
	Fx:FireClient(player, "Notify", text)
end

local function body(player: Player): (Model?, BasePart?, Humanoid?)
	local char = player.Character
	local root = char and char:FindFirstChild("HumanoidRootPart") :: BasePart?
	local hum = char and char:FindFirstChildOfClass("Humanoid")
	if char and char.Parent and root and hum and hum.Health > 0 then
		return char, root, hum
	end
	return nil, nil, nil
end

local function owns(data, prefix: string, entry): boolean
	return entry ~= nil and (entry.robux == nil or data.owned[prefix .. entry.key] == true)
end

local function build(player: Player, at: CFrame)
	local data = Data.get(player)
	if not data then return end
	local old = player.Character
	local char = Animals.character(data.look, player.Name)
	char:PivotTo(at)
	player.Character = char
	char.Parent = workspace
	;(char.PrimaryPart :: BasePart):SetNetworkOwner(player)
	if old then
		old:Destroy()
	end
	states[player].hidden = false
end

-- Переносит на этаж (и создаёт тело, если его нет)
local function goTo(player: Player, n: number)
	local st = states[player]
	local floor = floors[n]
	local at = CFrame.lookAt(floor.spawn, floor.spawn + Vector3.new(if n == 0 then 0 else 1, 0, 1))
	st.floor = n
	st.grace = os.clock() + 1.5 -- пока сервер видит старое положение, ничего не проверяем
	st.shield = os.clock() + 3.5
	local char, root = body(player)
	if char and root then
		root.AssemblyLinearVelocity = Vector3.zero
		char:PivotTo(at)
	else
		build(player, at)
	end
	player:SetAttribute("Floor", n)
	Fx:FireClient(player, "Floor", n)
end

local function die(player: Player, kind: string)
	local st = states[player]
	local fromFreedom = st.floor == 0
	Fx:FireClient(player, "Death", kind)
	st.undoUntil = if fromFreedom then os.clock() + 60 else 0
	goTo(player, 5)
	if fromFreedom then
		Fx:FireClient(player, "OfferUndo", 60)
	end
end

local function undoDeath(player: Player): boolean
	local st = states[player]
	if not st or os.clock() > st.undoUntil then
		return false
	end
	st.undoUntil = 0
	goTo(player, 0)
	Fx:FireClient(player, "UndoDone")
	notify(player, "Смерть отменена. Ты снова на воле!")
	return true
end

local function win(player: Player)
	local data = Data.get(player)
	data.wins += 1
	data.coins += Config.WinCoins
	goTo(player, 0)
	Fx:FireClient(player, "Win", Config.WinCoins)
	sync(player)
end

---------------------------------------------------------------- предметы

local function throwBanana(player: Player, st, root: BasePart, dir: Vector3)
	local floor = floors[st.floor]
	dir = if dir.Magnitude > 0.01 then dir.Unit else root.CFrame.LookVector * FLAT
	local far = 20
	local hit = workspace:Raycast(root.Position, dir * far, rayParams)
	if hit then
		far = math.max(hit.Distance - 1.5, 0)
	end
	local target = root.Position + dir * far
	target = Vector3.new(target.X, floor.origin.Y + 0.25, target.Z)
	local peel = Instance.new("Model")
	peel.Name = "Banana"
	for i = 0, 3 do
		local p = Map.block(peel, Vector3.new(0.6, 0.25, 1.7), Vector3.zero, Color3.fromRGB(255, 225, 50))
		p.CFrame = CFrame.Angles(0, i * math.pi / 2, 0) * CFrame.new(0, 0, -0.8) * CFrame.Angles(-0.25, 0, 0)
		p.CanCollide = false
		p.CanQuery = false
	end
	peel.WorldPivot = CFrame.identity
	peel:PivotTo(CFrame.new(target))
	peel:SetAttribute("From", root.Position) -- клиент рисует полёт
	peel.Parent = trash
	local now = os.clock()
	table.insert(bananas, { model = peel, pos = target, floor = st.floor, owner = player, live = now + 0.45, dies = now + 40 })
	if #bananas > 50 then
		table.remove(bananas, 1).model:Destroy()
	end
end

local use = {}

function use.banana(player, st, root, _, arg)
	throwBanana(player, st, root, if typeof(arg) == "Vector3" and arg.Magnitude < 10 then arg * FLAT else Vector3.zero)
	return true
end

function use.heart(player, st, root)
	if Brains.dance(st.floor, root.Position, 60, os.clock() + 5) == 0 then
		notify(player, "Рядом некому танцевать")
		return false
	end
	Fx:FireAllClients("Hearts", root.Position)
	return true
end

function use.invis(_, st, _, char)
	st.invisUntil = os.clock() + 3
	if not st.hidden then
		st.hidden = true
		for _, p in char:GetDescendants() do
			if p:IsA("BasePart") and p.Name ~= "HumanoidRootPart" then
				p.Transparency = 0.8
			end
		end
	end
	return true
end

function use.speed(player, st)
	st.boostUntil = os.clock() + 6
	Fx:FireClient(player, "Boost", 6)
	return true
end

function use.loud(player)
	if os.clock() - lastLoud < 8 then
		notify(player, "Дай ушам отдохнуть пару секунд")
		return false
	end
	lastLoud = os.clock()
	Fx:FireAllClients("Loud", player.DisplayName)
	return true
end

---------------------------------------------------------------- покупки

local function grant(player: Player, key: string)
	local data = Data.get(player)
	local item = key:match("^item_(.+)$")
	if item then
		data.items[item] = (data.items[item] or 0) + 1
		notify(player, "Куплено: " .. Config.Products[key].name)
	elseif key == "undo" then
		data.undo += 1
		if undoDeath(player) then
			data.undo -= 1
		else
			notify(player, "Отмена смерти сохранена на следующий раз")
		end
	else
		data.owned[key] = true
		notify(player, "Теперь твоё: " .. Config.Products[key].name)
	end
	sync(player)
end

MarketplaceService.ProcessReceipt = function(receipt)
	local later = Enum.ProductPurchaseDecision.NotProcessedYet
	local player = Players:GetPlayerByUserId(receipt.PlayerId)
	local st = player and states[player]
	if not player or not st or not st.saves then
		return later
	end
	local key = nil
	for k, entry in Config.Products do
		if entry.id == receipt.ProductId then key = k end
	end
	if not key then
		warn("Неизвестный товар", receipt.ProductId)
		return later
	end
	local data = Data.get(player)
	if not table.find(data.receipts, receipt.PurchaseId) then
		table.insert(data.receipts, receipt.PurchaseId)
		if #data.receipts > 60 then
			table.remove(data.receipts, 1)
		end
		grant(player, key)
	end
	-- робуксы забираем, только когда покупка точно записана
	return if Data.save(player) then Enum.ProductPurchaseDecision.PurchaseGranted else later
end

---------------------------------------------------------------- команды от клиента

local actions = {}

local function setLook(player: Player, look)
	local data = Data.get(player)
	if type(look) ~= "table" then return end
	local animal = Config.find(Config.Animals, look.animal)
	local color = Config.find(Config.Colors, look.color)
	local acc = Config.find(Config.Accessories, look.acc)
	if animal then data.look.animal = animal.key end
	if owns(data, "color_", color) then data.look.color = color.key end
	if owns(data, "acc_", acc) then data.look.acc = acc.key end
end

function actions.Ready(player)
	sync(player)
end

function actions.Play(player, st, look)
	setLook(player, look)
	local _, root = body(player)
	if st.playing and root then
		local at = root.CFrame
		build(player, at)
	elseif not st.playing then
		st.playing = true
		goTo(player, 5)
	end
	sync(player)
end

function actions.BuyCoins(player, _, key)
	local item = Config.find(Config.Items, key)
	local data = Data.get(player)
	if not item then return end
	if data.coins < item.coins then
		notify(player, "Не хватает монет. Можно взять за робуксы!")
		return
	end
	data.coins -= item.coins
	data.items[item.key] = (data.items[item.key] or 0) + 1
	sync(player)
end

function actions.BuyRobux(player, _, key)
	local entry = type(key) == "string" and Config.Products[key]
	if not entry or Data.get(player).owned[key] then return end
	if entry.id > 0 then
		MarketplaceService:PromptProductPurchase(player, entry.id)
	elseif RunService:IsStudio() then
		grant(player, key) -- тестовая бесплатная покупка, только в Studio
	else
		notify(player, "Этот товар скоро появится")
	end
end

function actions.Use(player, st, key, arg)
	local item = Config.find(Config.Items, key)
	local data = Data.get(player)
	local char, root = body(player)
	if not item or not char or not st.playing then return end
	if (data.items[item.key] or 0) < 1 then
		Fx:FireClient(player, "OpenShop")
		return
	end
	if use[item.key](player, st, root, char, arg) then
		data.items[item.key] -= 1
		sync(player)
	end
end

function actions.Undo(player)
	local data = Data.get(player)
	if data.undo > 0 then
		if undoDeath(player) then
			data.undo -= 1
			sync(player)
		end
	elseif os.clock() < states[player].undoUntil then
		actions.BuyRobux(player, nil, "undo")
	end
end

Action.OnServerEvent:Connect(function(player, name, ...)
	local st = states[player]
	if not st or type(name) ~= "string" or not actions[name] then return end
	-- не больше ~10 команд в секунду
	local now = os.clock()
	st.tokens = math.min(10, st.tokens + (now - st.tokenTime) * 10)
	st.tokenTime = now
	if st.tokens < 1 then return end
	st.tokens -= 1
	actions[name](player, st, ...)
end)

Look.OnServerEvent:Connect(function(player, dir)
	local st = states[player]
	if st and typeof(dir) == "Vector3" and dir.Magnitude < 2 then -- NaN тоже не пройдёт
		st.look = dir
	end
end)

---------------------------------------------------------------- вход и выход

local function join(player: Player)
	if states[player] then return end
	local stats = make("Folder", "leaderstats", player)
	local st = {
		floor = 5, grace = 0, shield = 0, undoUntil = 0, invisUntil = 0, boostUntil = 0, scareAt = 0,
		hidden = false, playing = false, saves = false, look = Vector3.zero, tokens = 10, tokenTime = os.clock(),
		statWins = make("IntValue", "Побеги", stats), statCoins = make("IntValue", "Монеты", stats),
	}
	local data, saves = Data.load(player)
	if not data then return end
	st.saves = saves
	states[player] = st
	sync(player)
	if not saves then
		notify(player, "Сохранения сейчас не работают, прогресс не запишется")
	end
end

Players.PlayerAdded:Connect(join)
for _, player in Players:GetPlayers() do
	task.spawn(join, player)
end
Players.PlayerRemoving:Connect(function(player)
	states[player] = nil
	local char = player.Character
	if char then char:Destroy() end
	if Data.get(player) then
		Data.release(player)
	end
end)
Data.start()

---------------------------------------------------------------- монстры

for n = 1, 5 do
	local floor = floors[n]
	local far = {}
	local limit = floor.maze.dist[floor.maze.exit] * 0.4
	for i, d in floor.maze.dist do
		if d >= limit then table.insert(far, i) end
	end
	for _, kind in Config.Floors[n].monsters do
		Brains.add(kind, floor, far[math.random(#far)], monsterFolder)
	end
end

local free = floors[0]

local function prompt(parent: Instance, text: string, key: Enum.KeyCode, offset: number, callback: (Player) -> ())
	local p = Instance.new("ProximityPrompt")
	p.ActionText = text
	p.KeyboardKeyCode = key
	p.GamepadKeyCode = if key == Enum.KeyCode.E then Enum.KeyCode.ButtonX else Enum.KeyCode.ButtonY
	p.HoldDuration = 0
	p.MaxActivationDistance = 12
	p.RequiresLineOfSight = false
	p.Exclusivity = Enum.ProximityPromptExclusivity.OnePerButton
	p.UIOffset = Vector2.new(0, offset)
	p.Parent = parent
	p.Triggered:Connect(function(player)
		if states[player] and states[player].floor == 0 then
			callback(player)
		end
	end)
	return p
end

local statues = {}
for i, kind in { "cat", "goose", "starer", "popper" } do
	local cell = Maze.index(free.maze, if i % 2 == 1 then 4 else 9, if i <= 2 then 5 else 9)
	local mon = Brains.add(kind, free, cell, monsterFolder)
	local anchor = Map.block(free.folder, Vector3.new(1, 1, 1), mon.pos + Vector3.new(0, 4, 0), Color3.new(1, 1, 1))
	anchor.Transparency = 1
	anchor.CanCollide = false
	anchor.CanQuery = false
	prompt(anchor, "Щёлкнуть по носу", Enum.KeyCode.F, 0, function()
		mon.node:SetAttribute("Slaps", mon.node:GetAttribute("Slaps") + 1)
	end)
	local revive = prompt(anchor, "ОЖИВИТЬ (опасно!)", Enum.KeyCode.E, 75, function(player)
		if mon.frozen then
			mon.frozen = false
			mon.danceUntil = os.clock() + 2 -- фора: сначала он разминается
			mon.aliveUntil = os.clock() + 45
			for other, st in states do
				if st.floor == 0 then
					notify(other, player.DisplayName .. " оживил: " .. Config.Monsters[kind].name .. ". БЕГИ!")
				end
			end
		end
	end)
	table.insert(statues, { mon = mon, anchor = anchor, revive = revive })
end

-- бесплатные предметы на воле
for i, item in Config.Items do
	local at = free.origin + Vector3.new((3 + i) * Config.CellSize - 8, 1.5, Config.CellSize * 11)
	local stand = Map.block(free.folder, Vector3.new(4, 3, 4), at, Color3.fromRGB(255, 170, 60), Enum.Material.WoodPlanks)
	local gui = make("BillboardGui", "Icon", stand)
	gui.Size = UDim2.fromScale(5, 5)
	gui.StudsOffset = Vector3.new(0, 4.5, 0)
	gui.MaxDistance = 120
	local label = make("TextLabel", "Text", gui)
	label.Size = UDim2.fromScale(1, 1)
	label.BackgroundTransparency = 1
	label.TextScaled = true
	label.Text = item.icon
	prompt(stand, item.name .. ": бесплатно", Enum.KeyCode.E, 0, function(player)
		local items = Data.get(player).items
		if (items[item.key] or 0) >= 9 then
			notify(player, "Карманы полные")
		else
			items[item.key] = (items[item.key] or 0) + 1
			sync(player)
		end
	end)
end

local back = Map.block(free.folder, Vector3.new(6, 9, 1), free.origin + Vector3.new(Config.CellSize * 11, 4.5, Config.CellSize * 2), Color3.fromRGB(214, 192, 98), Enum.Material.Fabric)
prompt(back, "Обратно в бекрумс", Enum.KeyCode.E, 0, function(player)
	states[player].undoUntil = 0
	goTo(player, 5)
end)

---------------------------------------------------------------- главный цикл, 10 раз в секунду

local function checkPlayer(player: Player, st, now: number, targets)
	local char, root, hum = body(player)
	if not char or not root or not hum then
		-- нажал «сбросить персонажа» или выпал из мира
		die(player, "popper")
		return
	end
	hum.WalkSpeed = if now < st.boostUntil then Config.BoostSpeed else Config.WalkSpeed
	if st.hidden and now >= st.invisUntil then
		st.hidden = false
		for _, p in char:GetDescendants() do
			if p:IsA("BasePart") and p.Name ~= "HumanoidRootPart" then
				p.Transparency = 0
			end
		end
	end
	if now < st.grace then return end

	local floor, pos = floors[st.floor], root.Position
	local depth = pos.Y - floor.origin.Y
	if depth < -14 then
		local delta = floor.exit and (pos - floor.exit) * FLAT
		if delta and depth > -60 and math.max(math.abs(delta.X), math.abs(delta.Z)) < Map.Hole then
			if st.floor == 1 then
				win(player)
			else
				goTo(player, st.floor - 1)
			end
		else
			goTo(player, st.floor) -- провалился сквозь карту: вернуть на старт этажа
		end
		return
	end

	table.insert(targets, { key = player, floor = st.floor, pos = pos, look = st.look, visible = now >= st.shield and now >= st.invisUntil })
	if st.floor == 0 then return end

	local cell = Map.cellAt(floor, pos)
	local coin = floor.coins[cell]
	if coin and now >= coin.back and (coin.part.Position - pos).Magnitude < 5 then
		coin.back = now + 25
		coin.part.Transparency = 1
		local data = Data.get(player)
		data.coins += Config.Floors[st.floor].coin
		Fx:FireClient(player, "Coin", Config.Floors[st.floor].coin)
		sync(player)
	end
	if floor.scares[cell] and now >= st.scareAt then
		st.scareAt = now + math.random(18, 35)
		Fx:FireClient(player, "Scare", if math.random(2) == 1 then "zoom" else "blur")
	end
end

local function tick10(dt: number)
	local now = os.clock()
	local targets = {}
	for player, st in table.clone(states) do
		if st.playing then
			checkPlayer(player, st, now, targets)
		end
	end
	for _, floor in floors do
		for _, coin in floor.coins do
			if coin.part.Transparency == 1 and now >= coin.back then
				coin.part.Transparency = 0
			end
		end
	end
	for player, kind in Brains.step(dt, now, targets) do
		die(player, kind)
	end
	for _, s in statues do
		s.anchor.Position = s.mon.pos + Vector3.new(0, 4, 0)
		s.revive.Enabled = s.mon.frozen
	end
	for i = #bananas, 1, -1 do
		local b = bananas[i]
		local gone = now > b.dies
		if not gone and now > b.live then
			gone = Brains.slip(b.floor, b.pos, 4.5, now + 4.5)
			if not gone then
				for _, t in targets do
					local delta = t.pos - b.pos
					if t.floor == b.floor and (delta * FLAT).Magnitude < 2.4 and delta.Y < 3.5 and (t.key ~= b.owner or now > b.live + 1.5) then
						Fx:FireClient(t.key, "Slip")
						gone = true
						break
					end
				end
			end
		end
		if gone then
			b.model:Destroy()
			table.remove(bananas, i)
		end
	end
end

local acc = 0
RunService.Heartbeat:Connect(function(dt)
	acc += dt
	if acc >= 0.1 then
		local step = math.min(acc, 0.3)
		acc = 0
		tick10(step)
	end
end)
