-- Скримеры, смерть, свет этажей
local Lighting = game:GetService("Lighting")
local TweenService = game:GetService("TweenService")
local RunService = game:GetService("RunService")
local Shared = game:GetService("ReplicatedStorage"):WaitForChild("Shared")
local Config = require(Shared.Config)
local Monsters = require(Shared.Monsters)
local Gui = require(script.Parent.Gui)
local Sound = require(script.Parent.Sound)

local Effects = {}
local blur = Gui.new("BlurEffect", { Size = 0 }, Lighting)
local tint = Gui.new("ColorCorrectionEffect", {}, Lighting)
local baseFov, shake = 70, 0
local floor = 5

local function tween(i: Instance, time: number, props, style: Enum.EasingStyle?)
	local t = TweenService:Create(i, TweenInfo.new(time, style or Enum.EasingStyle.Quad), props)
	t:Play()
	return t
end

function Effects.setFloor(n: number)
	floor = n
	local style = Config.Floors[n]
	Lighting.ClockTime = 14
	Lighting.GlobalShadows = n == 0
	Lighting.Brightness = if n == 0 then 2.5 else 0
	Lighting.EnvironmentDiffuseScale = if n == 0 then 0.5 else 0
	Lighting.EnvironmentSpecularScale = 0
	Lighting.Ambient = if style then style.ambient else Color3.fromRGB(130, 130, 130)
	Lighting.OutdoorAmbient = Lighting.Ambient
	Lighting.FogColor = if style then style.wall:Lerp(Color3.new(0, 0, 0), 0.75) else Color3.fromRGB(190, 220, 255)
	Lighting.FogStart = if style then 25 else 200
	Lighting.FogEnd = if style then style.fog else 1500
end

-- Выскакун вылетает сбоку. Не убивает, только пугает.
function Effects.scare(style: string)
	local camera = workspace.CurrentCamera
	local model = Monsters.model("popper")
	model.Parent = workspace
	local side = if math.random(2) == 1 then 1 else -1
	Sound.play("popper", 1)
	shake = 1
	if style == "zoom" then
		tween(camera, 0.18, { FieldOfView = 28 }, Enum.EasingStyle.Back)
		task.delay(0.75, function()
			tween(camera, 0.5, { FieldOfView = baseFov })
		end)
	else
		tween(blur, 0.15, { Size = 34 })
		tint.Saturation = -0.7
		task.delay(1.1, function()
			tween(blur, 2.2, { Size = 0 })
			tween(tint, 2.2, { Saturation = 0 })
		end)
	end
	local start = os.clock()
	local conn: RBXScriptConnection
	conn = RunService.RenderStepped:Connect(function()
		local t = (os.clock() - start) / 1.1
		if t >= 1 then
			conn:Disconnect()
			model:Destroy()
			return
		end
		-- влетел сбоку, завис перед камерой, улетел в другую сторону
		local x = if t < 0.25 then (1 - t / 0.25) * 14 elseif t < 0.65 then 0 else -((t - 0.65) / 0.35) ^ 2 * 18
		local wobble = math.sin(t * 70) * 0.12
		model:PivotTo(camera.CFrame * CFrame.new(x * side, -3 + wobble, -8) * CFrame.Angles(0, math.pi, wobble))
	end)
end

function Effects.death(screen, kind: string)
	local lines = Config.DeathLines[kind] or Config.DeathLines.popper
	local cover = Gui.new("Frame", { Size = UDim2.fromScale(1, 1), BackgroundColor3 = Color3.new(0, 0, 0), BorderSizePixel = 0, ZIndex = 20 }, screen)
	local view = Gui.new("ViewportFrame", {
		Size = UDim2.fromScale(1, 1), BackgroundTransparency = 1, ZIndex = 21,
		Ambient = Color3.fromRGB(150, 120, 120), LightColor = Color3.new(1, 1, 1), LightDirection = Vector3.new(0, -1, 1),
	}, cover)
	local camera = Gui.new("Camera", { FieldOfView = 50 }, view)
	view.CurrentCamera = camera
	Monsters.model(kind).Parent = view
	local y = Monsters.Height[kind] * (if kind == "starer" or kind == "goose" then 0.82 else 0.5)
	camera.CFrame = CFrame.lookAt(Vector3.new(0, y, -17), Vector3.new(0, y, 0))
	tween(camera, 0.35, { CFrame = CFrame.lookAt(Vector3.new(0, y, -7.5), Vector3.new(0, y, 0)) }, Enum.EasingStyle.Back)
	Gui.label(cover, lines[math.random(#lines)], UDim2.fromScale(0.8, 0.12), UDim2.fromScale(0.1, 0.8), { ZIndex = 22, TextStrokeTransparency = 0 })
	Sound.play("death", 1)
	task.delay(0.9, function()
		tween(view, 0.35, { ImageTransparency = 1 })
		tween(cover, 0.35, { BackgroundTransparency = 1 })
		task.wait(0.8)
		cover:Destroy()
	end)
end

function Effects.hearts(pos: Vector3)
	for _ = 1, 14 do
		local p = Gui.new("Part", { Size = Vector3.one * 0.2, Transparency = 1, Anchored = true, CanCollide = false, CanQuery = false, CanTouch = false,
			Position = pos + Vector3.new(math.random(-9, 9), math.random(0, 3), math.random(-9, 9)) }, workspace)
		local b = Gui.new("BillboardGui", { Size = UDim2.fromScale(1.8, 1.8) }, p)
		Gui.label(b, "💖", UDim2.fromScale(1, 1), UDim2.new())
		tween(p, 2, { Position = p.Position + Vector3.new(0, 8, 0) })
		game:GetService("Debris"):AddItem(p, 2)
	end
end

function Effects.boost(seconds: number)
	baseFov = 88
	tween(workspace.CurrentCamera, 0.3, { FieldOfView = baseFov })
	task.delay(seconds, function()
		baseFov = 70
		tween(workspace.CurrentCamera, 0.4, { FieldOfView = baseFov })
	end)
end

function Effects.quake()
	shake = 2
end

-- вызывается после обновления камеры
function Effects.step(dt: number, now: number)
	if shake > 0.01 then
		shake *= math.exp(-3 * dt)
		local a = 0.05 * shake
		workspace.CurrentCamera.CFrame *= CFrame.Angles(math.sin(now * 50) * a, math.cos(now * 43) * a, 0)
	end
	-- на нижних этажах свет мягко проседает
	tint.Brightness = if floor == 1 or floor == 2 then math.min(0, math.sin(now * 0.9) * math.sin(now * 2.3)) * 0.09 else 0
end

return Effects
