-- Внешность монстров. Низ модели на y = 0, перёд смотрит в -Z.
local Build = require(script.Parent.Build)

local Monsters = {}
local part = Build.part
local v3, cf, rgb = Vector3.new, CFrame.new, Color3.fromRGB
local BLACK, WHITE = rgb(15, 15, 18), rgb(255, 255, 255)
local NEON = { material = Enum.Material.Neon }

Monsters.Height = { cat = 7, goose = 6.5, starer = 11, popper = 6 }

local builders = {}

function builders.cat(m) -- Котость: шар-кот, катится целиком
	local fur, dark, c = rgb(240, 150, 60), rgb(190, 95, 30), v3(0, 3.5, 0)
	part(m, "ball", v3(7, 7, 7), cf(c), fur)
	for _, s in { -1, 1 } do
		-- ухо из двух клиньев
		local ear = cf(c) * CFrame.Angles(0, 0, -0.55 * s) * cf(0, 3.7, -0.4)
		part(m, "wedge", v3(0.7, 1.7, 0.9), ear * CFrame.Angles(0, math.pi / 2, 0) * cf(0, 0, -0.45), dark)
		part(m, "wedge", v3(0.7, 1.7, 0.9), ear * CFrame.Angles(0, -math.pi / 2, 0) * cf(0, 0, -0.45), dark)
		part(m, "ball", v3(1.9, 2.1, 1), cf(1.25 * s, 4.4, -2.95), WHITE)
		part(m, "ball", v3(0.6, 1.5, 0.5), cf(1.15 * s, 4.4, -3.4), BLACK)
		part(m, "ball", v3(1.3, 0.9, 0.9), cf(0.55 * s, 2.85, -3.25), rgb(255, 225, 190))
		for k = -1, 1 do -- усы
			part(m, "box", v3(2, 0.07, 0.07), cf(2.1 * s, 2.9 + k * 0.3, -3.2) * CFrame.Angles(0, -0.35 * s, 0.15 * k * s), WHITE)
		end
		for k = 0, 2 do -- полоски по бокам
			part(m, "ball", v3(0.3, 3.4 - k * 0.5, 0.7), cf(3.35 * s * (1 - k * 0.09), 3.7, -0.9 + k * 1.3), dark)
		end
	end
	part(m, "ball", v3(0.75, 0.5, 0.5), cf(0, 3.35, -3.6), rgb(255, 110, 140))
	part(m, "ball", v3(1.7, 1.5, 0.8), cf(0, 1.75, -2.85), rgb(120, 20, 35))
	for _, s in { -1, 1 } do
		part(m, "ball", v3(0.3, 0.7, 0.3), cf(0.45 * s, 2.15, -3.2), WHITE)
	end
	for k = 0, 3 do -- хвост
		part(m, "ball", v3(0.9, 0.9, 1.1), cf(0, 3.5 + k * 0.6, 3.5 + k * 0.45), if k % 2 == 0 then fur else dark)
	end
end

function builders.goose(m) -- Гусь: злой
	local orange = rgb(255, 130, 20)
	part(m, "ball", v3(3, 2.8, 4.6), cf(0, 2.7, 0.6), WHITE)
	part(m, "ball", v3(1.1, 3.6, 1.1), cf(0, 4.4, -1.3) * CFrame.Angles(-0.2, 0, 0), WHITE)
	part(m, "ball", v3(1.6, 1.5, 1.8), cf(0, 6, -1.8), WHITE)
	part(m, "ball", v3(0.8, 0.35, 1.5), cf(0, 6, -3), orange)
	part(m, "ball", v3(0.7, 0.3, 1.2), cf(0, 5.65, -2.8) * CFrame.Angles(-0.35, 0, 0), orange)
	part(m, "wedge", v3(1.6, 1.2, 1.6), cf(0, 3.4, 3) * CFrame.Angles(0, math.pi, 0), rgb(225, 225, 230))
	for _, s in { -1, 1 } do
		part(m, "ball", v3(0.3, 0.45, 0.45), cf(0.65 * s, 6.25, -2.25), rgb(230, 20, 20), NEON)
		part(m, "box", v3(0.7, 0.16, 0.2), cf(0.5 * s, 6.65, -2.5) * CFrame.Angles(0, 0, 0.5 * s), BLACK)
		part(m, "ball", v3(0.6, 2, 3.4), cf(1.6 * s, 3.1, 0.8) * CFrame.Angles(0.2, 0, 0.45 * s), rgb(235, 235, 240))
		part(m, "box", v3(0.3, 1.5, 0.3), cf(0.7 * s, 0.8, 0.5), orange)
		part(m, "box", v3(0.9, 0.18, 1.2), cf(0.7 * s, 0.1, 0.2), orange)
	end
end

function builders.starer(m) -- Смотрун: замирает, пока на него смотрят
	part(m, "ball", v3(1.7, 6, 1.3), cf(0, 5.4, 0), BLACK)
	part(m, "ball", v3(2.7, 3.1, 2.4), cf(0, 8.9, -0.1), BLACK)
	for _, s in { -1, 1 } do
		part(m, "ball", v3(1.15, 1.35, 0.5), cf(0.65 * s, 9.2, -1.1), WHITE, NEON)
		part(m, "ball", v3(0.28, 0.34, 0.2), cf(0.6 * s, 9.2, -1.36), BLACK)
		part(m, "box", v3(0.35, 5, 0.35), cf(1.25 * s, 4.9, -0.1) * CFrame.Angles(0, 0, 0.12 * s), BLACK)
		part(m, "box", v3(0.4, 3.2, 0.4), cf(0.45 * s, 1.6, 0), BLACK)
		for k = -1, 1 do
			part(m, "box", v3(0.12, 0.9, 0.12), cf((1.55 + k * 0.17) * s, 2.1, -0.1), BLACK)
		end
	end
	for k = -3, 3 do -- улыбка
		part(m, "box", v3(0.2, 0.32, 0.12), cf(k * 0.23, 7.95 + k * k * 0.045, -1.13 + math.abs(k) * 0.07), WHITE, NEON)
	end
	-- праздничный колпак
	for k = 0, 3 do
		part(m, "cylinder", v3(0.36, 1.3 - k * 0.32, 1.3 - k * 0.32), cf(0, 10.45 + k * 0.34, 0) * CFrame.Angles(0, 0, math.pi / 2),
			if k % 2 == 0 then rgb(255, 70, 130) else rgb(70, 200, 255))
	end
end

function builders.popper(m) -- Выскакун: вылетает сбоку и пугает
	local skin = rgb(120, 60, 190)
	part(m, "ball", v3(6, 6, 5), cf(0, 3, 0), skin)
	part(m, "ball", v3(4.4, 2.9, 1.6), cf(0, 1.9, -2), rgb(90, 5, 20))
	part(m, "ball", v3(1.6, 0.7, 1.8), cf(0, 1.1, -2.7), rgb(255, 90, 130))
	for k = -2, 2 do
		part(m, "wedge", v3(0.5, 0.8, 0.35), cf(k * 0.7, 2.75 - math.abs(k) * 0.17, -2.65 + math.abs(k) * 0.12) * CFrame.Angles(math.pi, 0, 0), WHITE)
	end
	for i, s in { -1, 1 } do
		local size = if i == 1 then 2 else 1.4
		part(m, "ball", v3(size, size, size), cf(1.25 * s, 4.5, -2), WHITE)
		part(m, "ball", v3(size * 0.4, size * 0.4, 0.4), cf(1.2 * s, 4.45, -2 - size * 0.46), BLACK)
		for k = 0, 2 do
			part(m, "ball", v3(0.5, 1.5, 0.5), cf((0.5 + k * 0.8) * s, 6 - k * 0.45, 0) * CFrame.Angles(0, 0, -(0.2 + k * 0.35) * s), rgb(70, 230, 120))
		end
	end
end

function Monsters.model(kind: string): Model
	local m = Instance.new("Model")
	m.Name = kind
	builders[kind](m)
	-- точка вращения: у кота центр шара, у остальных ноги
	m.WorldPivot = if kind == "cat" then cf(0, 3.5, 0) else CFrame.identity
	return m
end

return Monsters
