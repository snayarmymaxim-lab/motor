-- Зверушки, за которых бегают игроки. Перёд модели смотрит в -Z, лапы стоят на y = -1.6.
local Build = require(script.Parent.Build)
local Config = require(script.Parent.Config)

local Animals = {}
local part = Build.part
local v3, cf, rgb = Vector3.new, CFrame.new, Color3.fromRGB
local BLACK, WHITE = rgb(20, 20, 22), rgb(255, 255, 255)

local function eyes(m, x, y, z, size)
	for _, s in { -1, 1 } do
		part(m, "ball", v3(size, size, size), cf(x * s, y, z), WHITE)
		part(m, "ball", v3(size * 0.55, size * 0.6, size * 0.4), cf(x * s, y, z - size * 0.38), BLACK)
	end
end

local function legs(m, list, size, color, look)
	for i, pos in list do
		local p = part(m, "box", size, cf(pos), color, look)
		p.Name = "Leg" .. i
	end
end

local builders = {}

function builders.pig(m, c, look)
	local dark = c:Lerp(rgb(200, 70, 100), 0.35)
	part(m, "ball", v3(2.3, 2, 2.9), cf(0, 0, 0.2), c, look)
	part(m, "ball", v3(1.8, 1.7, 1.6), cf(0, 0.55, -1.35), c, look).Name = "Head"
	part(m, "cylinder", v3(0.4, 0.8, 0.8), cf(0, 0.4, -2.15) * CFrame.Angles(0, math.pi / 2, 0), dark)
	for _, s in { -1, 1 } do
		part(m, "ball", v3(0.16, 0.24, 0.1), cf(0.17 * s, 0.4, -2.36), BLACK)
		part(m, "wedge", v3(0.55, 0.6, 0.4), cf(0.55 * s, 1.45, -1.2) * CFrame.Angles(0.3, 0, -0.35 * s), dark)
	end
	eyes(m, 0.45, 0.85, -1.95, 0.42)
	part(m, "ball", v3(0.35, 0.35, 0.7), cf(0, 0.4, 1.75), dark)
	legs(m, { v3(-0.6, -1.15, -0.6), v3(0.6, -1.15, -0.6), v3(-0.6, -1.15, 0.95), v3(0.6, -1.15, 0.95) }, v3(0.55, 0.9, 0.55), dark)
	return v3(0, 1.4, -1.35), v3(0, 0.85, -2.1)
end

function builders.monkey(m, c, look)
	local face = rgb(240, 200, 160)
	part(m, "ball", v3(1.7, 1.9, 1.4), cf(0, -0.35, 0.1), c, look)
	part(m, "ball", v3(1.1, 1.3, 0.5), cf(0, -0.4, -0.45), face)
	part(m, "ball", v3(1.9, 1.8, 1.7), cf(0, 1.2, -0.1), c, look).Name = "Head"
	part(m, "ball", v3(1.4, 1.2, 0.6), cf(0, 1.1, -0.75), face)
	part(m, "ball", v3(0.8, 0.5, 0.45), cf(0, 0.8, -1), face)
	part(m, "box", v3(0.5, 0.07, 0.05), cf(0, 0.72, -1.21), BLACK)
	for _, s in { -1, 1 } do
		part(m, "ball", v3(0.4, 0.75, 0.75), cf(1.02 * s, 1.25, 0), face)
	end
	eyes(m, 0.32, 1.4, -0.98, 0.42)
	for i = 1, 4 do -- хвост крючком
		part(m, "ball", v3(0.35, 0.6, 0.45), cf(0, -1.1 + i * 0.4, 0.8 + math.sin(i * 0.9) * 0.45), c, look)
	end
	legs(m, { v3(-0.45, -1.2, 0), v3(0.45, -1.2, 0), v3(-0.95, -0.35, 0), v3(0.95, -0.35, 0) }, v3(0.4, 0.8, 0.4), c, look)
	return v3(0, 2.05, -0.1), v3(0, 1.4, -1.1)
end

function builders.duck(m, c, look)
	local orange = rgb(255, 140, 30)
	part(m, "ball", v3(1.9, 1.7, 2.6), cf(0, -0.3, 0.2), c, look)
	part(m, "ball", v3(1.5, 1.5, 1.5), cf(0, 1, -0.75), c, look).Name = "Head"
	part(m, "ball", v3(0.95, 0.3, 0.95), cf(0, 0.85, -1.6), orange)
	part(m, "wedge", v3(0.7, 0.7, 0.8), cf(0, 0.1, 1.45) * CFrame.Angles(0, math.pi, 0), c, look)
	for _, s in { -1, 1 } do
		part(m, "ball", v3(0.3, 0.9, 1.5), cf(0.95 * s, -0.2, 0.3) * CFrame.Angles(0.25, 0, 0), c:Lerp(WHITE, 0.3), look)
	end
	eyes(m, 0.42, 1.25, -1.35, 0.4)
	legs(m, { v3(-0.45, -1.3, 0.1), v3(0.45, -1.3, 0.1) }, v3(0.35, 0.6, 0.6), orange)
	return v3(0, 1.75, -0.75), v3(0, 1.25, -1.5)
end

function builders.frog(m, c, look)
	local belly = c:Lerp(WHITE, 0.55)
	part(m, "ball", v3(2.3, 1.7, 2.3), cf(0, -0.4, 0.2), c, look)
	part(m, "ball", v3(1.7, 1.2, 0.8), cf(0, -0.6, -0.65), belly)
	part(m, "ball", v3(2.3, 1.4, 1.8), cf(0, 0.55, -0.5), c, look).Name = "Head"
	part(m, "box", v3(1.3, 0.08, 0.1), cf(0, 0.35, -1.33), BLACK)
	for _, s in { -1, 1 } do
		part(m, "ball", v3(0.8, 0.8, 0.8), cf(0.65 * s, 1.25, -0.6), c, look)
	end
	eyes(m, 0.65, 1.32, -0.92, 0.5)
	legs(m, { v3(-0.8, -1.25, -0.6), v3(0.8, -1.25, -0.6), v3(-1.05, -1.2, 0.8), v3(1.05, -1.2, 0.8) }, v3(0.5, 0.7, 0.7), c, look)
	return v3(0, 1.2, -0.4), v3(0, 1.32, -1.2)
end

-- top = макушка, face = точка между глазами
local accessories = {}

function accessories.tophat(m, top)
	local up = CFrame.Angles(0, 0, math.pi / 2)
	part(m, "cylinder", v3(0.12, 1.7, 1.7), cf(top) * up, BLACK)
	part(m, "cylinder", v3(1.1, 1.1, 1.1), cf(top + v3(0, 0.55, 0)) * up, BLACK)
	part(m, "cylinder", v3(0.22, 1.15, 1.15), cf(top + v3(0, 0.2, 0)) * up, rgb(200, 30, 40))
end

function accessories.crown(m, top)
	local gold = { material = Enum.Material.Metal }
	part(m, "cylinder", v3(0.4, 1.2, 1.2), cf(top + v3(0, 0.1, 0)) * CFrame.Angles(0, 0, math.pi / 2), rgb(255, 200, 40), gold)
	for i = 0, 5 do
		local a = i / 6 * math.pi * 2
		local at = top + v3(math.cos(a) * 0.5, 0.45, math.sin(a) * 0.5)
		part(m, "box", v3(0.2, 0.45, 0.2), cf(at), rgb(255, 200, 40), gold)
		part(m, "ball", v3(0.22, 0.22, 0.22), cf(at + v3(0, 0.3, 0)), rgb(230, 40, 60))
	end
end

function accessories.glasses(m, _, face)
	for _, s in { -1, 1 } do
		part(m, "box", v3(0.75, 0.45, 0.12), cf(face + v3(0.46 * s, 0, -0.16)), BLACK)
	end
	part(m, "box", v3(1.9, 0.12, 0.12), cf(face + v3(0, 0.2, -0.16)), BLACK)
end

function accessories.propeller(m, top)
	local up = CFrame.Angles(0, 0, math.pi / 2)
	part(m, "ball", v3(1.3, 0.8, 1.3), cf(top), rgb(220, 50, 60))
	part(m, "cylinder", v3(0.6, 0.12, 0.12), cf(top + v3(0, 0.6, 0)) * up, rgb(230, 230, 230))
	part(m, "box", v3(1.9, 0.06, 0.3), cf(top + v3(0, 0.9, 0)), rgb(70, 150, 255)).Name = "Propeller"
end

function accessories.bow(m, top)
	local at = top + v3(0.45, 0, 0)
	for _, s in { -1, 1 } do
		part(m, "ball", v3(0.75, 0.55, 0.3), cf(at + v3(0.35 * s, 0.05, 0)) * CFrame.Angles(0, 0, 0.4 * s), rgb(240, 40, 90))
	end
	part(m, "ball", v3(0.3, 0.3, 0.35), cf(at), rgb(190, 20, 60))
end

-- Просто моделька (для меню)
function Animals.model(look): Model
	local m = Instance.new("Model")
	local color = Config.find(Config.Colors, look.color) or Config.Colors[1]
	local top, face = (builders[look.animal] or builders.pig)(m, color.color, { material = color.material })
	if accessories[look.acc] then
		accessories[look.acc](m, top, face)
	end
	return m
end

-- Живой персонаж с Humanoid
function Animals.character(look, name: string): Model
	local m = Animals.model(look)
	m.Name = name
	local root = Instance.new("Part")
	root.Name = "HumanoidRootPart"
	root.Size = v3(2, 2, 1.6)
	root.Transparency = 1
	root.CanCollide = true
	for _, p in m:GetChildren() do
		if p:IsA("BasePart") then
			p.Anchored = false
			p.Massless = true
			local moving = p.Name:sub(1, 3) == "Leg" or p.Name == "Propeller"
			local joint: any = Instance.new(if moving then "Motor6D" else "Weld")
			joint.Name = p.Name .. "Joint"
			joint.Part0 = root
			joint.Part1 = p
			-- лапы крутятся вокруг своего верха
			local pivot = if moving and p.Name ~= "Propeller" then cf(0, p.Size.Y / 2, 0) else CFrame.identity
			joint.C0 = p.CFrame * pivot
			joint.C1 = pivot
			joint.Parent = root
		end
	end
	root.Parent = m
	m.PrimaryPart = root

	local hum = Instance.new("Humanoid")
	hum.RigType = Enum.HumanoidRigType.R15
	hum.AutomaticScalingEnabled = false
	hum.RequiresNeck = false
	hum.BreakJointsOnDeath = false
	hum.HipHeight = 0.6
	hum.WalkSpeed = Config.WalkSpeed
	hum.UseJumpPower = true
	hum.JumpPower = Config.JumpPower
	hum.Parent = m
	return m
end

return Animals
