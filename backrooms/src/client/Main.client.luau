local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local RunService = game:GetService("RunService")
local UserInputService = game:GetService("UserInputService")
local MarketplaceService = game:GetService("MarketplaceService")
local StarterGui = game:GetService("StarterGui")

local Shared = ReplicatedStorage:WaitForChild("Shared")
local Config = require(Shared.Config)
local Gui = require(script.Parent.Gui)
local Menu = require(script.Parent.Menu)
local Hud = require(script.Parent.Hud)
local MonsterView = require(script.Parent.MonsterView)
local Effects = require(script.Parent.Effects)
local Sound = require(script.Parent.Sound)

local player = Players.LocalPlayer
local Action = ReplicatedStorage:WaitForChild("Action") :: RemoteEvent
local Fx = ReplicatedStorage:WaitForChild("Fx") :: RemoteEvent
local Look = ReplicatedStorage:WaitForChild("Look") :: UnreliableRemoteEvent

local function send(...)
	Action:FireServer(...)
end

---------------------------------------------------------------- интерфейс

local screen = Gui.new("ScreenGui", { Name = "Game", ResetOnSpawn = false, IgnoreGuiInset = false, ZIndexBehavior = Enum.ZIndexBehavior.Sibling }, player:WaitForChild("PlayerGui"))
local cover = Gui.new("ScreenGui", { Name = "Cover", ResetOnSpawn = false, IgnoreGuiInset = true, DisplayOrder = 5 }, player.PlayerGui)

-- Цена в робуксах берётся с сайта, а если товара ещё нет, то из Config
local realPrice: { [string]: number } = {}
local function price(key: string): string
	return "R$ " .. (realPrice[key] or Config.Products[key].robux)
end

local menu, hud

local function useItem(key: string)
	local look = workspace.CurrentCamera.CFrame.LookVector
	send("Use", key, Vector3.new(look.X, 0, look.Z))
end

hud = Hud.create(screen, send, price, useItem, function()
	menu.open()
	hud.root.Visible = false
end)
menu = Menu.create(screen, send, price)
menu.onClose = function()
	hud.root.Visible = true
end

local function fit()
	local size = workspace.CurrentCamera.ViewportSize
	local value = math.clamp(math.min(size.X / 800, (size.Y - 58) / 440), 0.45, 1.5)
	menu.scale.Scale = value
	hud.scale(value)
end
fit()
workspace.CurrentCamera:GetPropertyChangedSignal("ViewportSize"):Connect(fit)

task.spawn(function()
	for _ = 1, 10 do -- встроенные окна грузятся не сразу
		if pcall(function()
			StarterGui:SetCoreGuiEnabled(Enum.CoreGuiType.Backpack, false)
			StarterGui:SetCoreGuiEnabled(Enum.CoreGuiType.Health, false)
		end) then break end
		task.wait(0.5)
	end
end)

---------------------------------------------------------------- события сервера

local state
local exitPos: Vector3? = nil
local handlers = {}

function handlers.State(new)
	state = new
	hud.update(new)
	menu.update(new)
end
function handlers.Notify(text)
	hud.notify(text)
end
function handlers.Floor(n)
	Effects.setFloor(n)
	hud.setFloor(n)
	if n > 0 then
		hud.big("Этаж " .. n)
	end
end
function handlers.Death(kind)
	Effects.death(cover, kind)
end
function handlers.Win(coins)
	hud.big("ТЫ НА ВОЛЕ! +" .. coins .. " 🪙", Color3.fromRGB(120, 255, 140))
end
handlers.Scare = Effects.scare
handlers.Hearts = Effects.hearts
handlers.Boost = Effects.boost
function handlers.Loud(name)
	Sound.play("loud", 1)
	Effects.quake()
	hud.big("📢 " .. name .. ": МЯЯЯУ!", Color3.fromRGB(255, 120, 170))
end
function handlers.Coin(amount)
	Sound.play("coin", 0.5)
	hud.notify("+" .. amount .. " 🪙")
end
function handlers.OpenShop()
	hud.openShop()
end
function handlers.OfferUndo(seconds)
	hud.offerUndo(seconds)
end
function handlers.UndoDone()
	hud.hideUndo()
end
function handlers.Slip()
	local char = player.Character
	local hum = char and char:FindFirstChildOfClass("Humanoid")
	local root = char and char:FindFirstChild("HumanoidRootPart") :: BasePart?
	if hum and root then
		hum.PlatformStand = true
		root.AssemblyLinearVelocity += Vector3.new(0, 22, 0)
		root.AssemblyAngularVelocity = root.CFrame.RightVector * 14
		hud.notify("Банан!")
		task.wait(1.3)
		hum.PlatformStand = false
		hum:ChangeState(Enum.HumanoidStateType.GettingUp)
	end
end

Fx.OnClientEvent:Connect(function(name, ...)
	if handlers[name] then
		handlers[name](...)
	end
end)
send("Ready")

task.spawn(function()
	for key, entry in Config.Products do
		if entry.id > 0 then
			local ok, info = pcall(MarketplaceService.GetProductInfoAsync, MarketplaceService, entry.id, Enum.InfoType.Product)
			if ok and info.PriceInRobux then
				realPrice[key] = info.PriceInRobux
			end
		end
	end
	if state then handlers.State(state) end
end)

---------------------------------------------------------------- персонаж и камера

local function onCharacter(char: Model)
	local hum = char:WaitForChild("Humanoid", 10)
	if hum then
		local camera = workspace.CurrentCamera
		camera.CameraType = Enum.CameraType.Custom
		camera.CameraSubject = hum :: Humanoid
	end
end
player.CharacterAdded:Connect(onCharacter)
if player.Character then
	task.spawn(onCharacter, player.Character)
end

UserInputService.InputBegan:Connect(function(input, busy)
	if busy or menu.opened then return end
	for i, code in { Enum.KeyCode.One, Enum.KeyCode.Two, Enum.KeyCode.Three, Enum.KeyCode.Four, Enum.KeyCode.Five } do
		if input.KeyCode == code and Config.Items[i] then
			useItem(Config.Items[i].key)
		end
	end
	if input.KeyCode == Enum.KeyCode.B then
		hud.toggleShop()
	end
end)

-- лапки бегают у всех игроков
local rest: { [Motor6D]: CFrame } = setmetatable({}, { __mode = "k" }) :: any
local function animate(now: number)
	for _, other in Players:GetPlayers() do
		local char = other.Character
		local root = char and char:FindFirstChild("HumanoidRootPart") :: BasePart?
		if root then
			local flat = root.AssemblyLinearVelocity * Vector3.new(1, 0, 1)
			local power = math.clamp(flat.Magnitude / 16, 0, 1.3)
			for _, joint in root:GetChildren() do
				if joint:IsA("Motor6D") then
					rest[joint] = rest[joint] or joint.C0
					if joint.Name == "PropellerJoint" then
						joint.C0 = rest[joint] * CFrame.Angles(0, now * (4 + power * 22), 0)
					else
						local n = tonumber(joint.Name:match("%d")) or 1
						local phase = if n == 1 or n == 4 then 0 else math.pi
						joint.C0 = rest[joint] * CFrame.Angles(math.sin(now * 17 + phase) * 0.9 * power, 0, 0)
					end
				end
			end
		end
	end
end

-- брошенный банан летит дугой
local function fly(peel: Instance)
	local from = peel:GetAttribute("From")
	if not from or not peel:IsA("Model") then return end
	local goal, start = peel:GetPivot(), os.clock()
	while peel.Parent do
		local t = math.min((os.clock() - start) / 0.45, 1)
		local pos = (from :: Vector3):Lerp(goal.Position, t) + Vector3.new(0, math.sin(t * math.pi) * 4, 0)
		peel:PivotTo(CFrame.new(pos) * CFrame.Angles(t * math.pi * 4, 0, 0))
		if t >= 1 then
			peel:PivotTo(goal)
			break
		end
		RunService.RenderStepped:Wait()
	end
end
workspace:WaitForChild("Bananas").ChildAdded:Connect(fly)

---------------------------------------------------------------- каждый кадр

MonsterView.start()
Effects.setFloor(5)
Sound.preload()

local function findExit(n: number)
	local map = workspace:FindFirstChild("Map")
	local folder = map and map:FindFirstChild("Floor" .. n)
	exitPos = folder and folder:GetAttribute("Exit") :: Vector3?
end

local lookAt, slow = 0, 0
RunService:BindToRenderStep("Game", Enum.RenderPriority.Camera.Value + 1, function(dt)
	local now = os.clock()
	local char = player.Character
	local root = char and char:FindFirstChild("HumanoidRootPart") :: BasePart?
	local camera = workspace.CurrentCamera
	if not root then -- до старта камера гуляет по пятому этажу
		local map = workspace:FindFirstChild("Map")
		local floor = map and map:FindFirstChild("Floor5")
		local at = floor and floor:GetAttribute("Spawn") :: Vector3?
		if at then
			camera.CameraType = Enum.CameraType.Scriptable
			camera.CFrame = CFrame.new(at - Vector3.new(0, 2, 0)) * CFrame.Angles(0, now * 0.12, 0)
		end
	end
	local ear = if root then root.Position else camera.CFrame.Position
	MonsterView.step(dt, now, ear)
	Effects.step(dt, now)
	animate(now)
	if now > lookAt then
		lookAt = now + 0.12
		Look:FireServer(camera.CFrame.LookVector)
	end
	if now > slow then
		slow = now + 0.25
		local n = player:GetAttribute("Floor")
		if root and n and n > 0 then
			findExit(n)
			if exitPos then
				hud.setExit(math.floor(((exitPos - root.Position) * Vector3.new(1, 0, 1)).Magnitude / 3))
			end
		end
	end
end)
