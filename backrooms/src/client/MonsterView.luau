-- Рисует монстров: плавное движение, качение, танцы, падения
local Players = game:GetService("Players")
local Shared = game:GetService("ReplicatedStorage"):WaitForChild("Shared")
local Config = require(Shared.Config)
local Monsters = require(Shared.Monsters)
local Gui = require(script.Parent.Gui)
local Sound = require(script.Parent.Sound)

local View = {}
local player = Players.LocalPlayer
local FLAT = Vector3.new(1, 0, 1)
local views: { [Instance]: any } = {}
local folder: Folder

local function add(node: Instance)
	local kind = node:GetAttribute("Kind")
	local model = Monsters.model(kind)
	local head = Instance.new("Part") -- точка для надписи
	head.Size = Vector3.new(0.2, 0.2, 0.2)
	head.Transparency = 1
	head.Anchored = true
	head.CanCollide = false
	head.CanQuery = false
	head.CanTouch = false
	head.Parent = folder
	local bubble = Gui.new("BillboardGui", { Size = UDim2.fromScale(7, 2.2), MaxDistance = 130, Enabled = false }, head)
	Gui.label(bubble, Config.Bubbles[kind], UDim2.fromScale(1, 1), UDim2.new(), { TextStrokeTransparency = 0, TextColor3 = Color3.new(1, 1, 1) })
	local v = {
		node = node, kind = kind, model = model, head = head, bubble = bubble,
		pos = node:GetAttribute("Pos"), facing = Vector3.new(0, 0, -1), roll = 0, fall = 0, slapAt = -10, talkAt = 0,
	}
	node:GetAttributeChangedSignal("Slaps"):Connect(function()
		v.slapAt = os.clock()
		v.talkAt = 0
	end)
	model:PivotTo(CFrame.new(v.pos + Vector3.new(0, if kind == "cat" then 3.5 else 0, 0)))
	views[node] = v
end

function View.start(root: Instance)
	folder = Gui.new("Folder", { Name = "MonsterModels" }, workspace)
	local source = game:GetService("ReplicatedStorage"):WaitForChild("Monsters")
	source.ChildAdded:Connect(add)
	for _, node in source:GetChildren() do
		add(node)
	end
end

local function update(v, dt: number, now: number, ear: Vector3)
	local goal: Vector3 = v.node:GetAttribute("Pos")
	local state: string = v.node:GetAttribute("State")
	local before = v.pos
	if (goal - before).Magnitude > 40 then
		v.pos = goal
	else
		v.pos = before:Lerp(goal, 1 - math.exp(-9 * dt))
	end
	local moved = (v.pos - before) * FLAT
	local speed = moved.Magnitude / math.max(dt, 0.001)
	if speed > 1 then
		local turned = v.facing:Lerp(moved.Unit, 1 - math.exp(-10 * dt))
		if turned.Magnitude > 0.05 then
			v.facing = turned.Unit
		end
	elseif state == "frozen" or state == "rest" or state == "stare" then
		local delta = (ear - v.pos) * FLAT
		if delta.Magnitude > 1 then v.facing = delta.Unit end
	end

	local base = CFrame.lookAt(v.pos, v.pos + v.facing)
	local lift, turn, lean, tip = 0, 0, 0, 0
	v.fall += ((if state == "slip" then 1 else 0) - v.fall) * (1 - math.exp(-12 * dt))
	if state == "dance" then
		lift = math.abs(math.sin(now * 9)) * 1.6
		turn = now * 5
		lean = math.sin(now * 9) * 0.35
	elseif speed > 1 and v.kind ~= "cat" then
		lift = math.abs(math.sin(now * speed * 0.7)) * 0.5
		lean = math.sin(now * speed * 0.7) * 0.14
	end
	local slap = now - v.slapAt
	if slap < 0.8 then -- щелбан: подпрыгнул и закрутился
		lift += math.sin(slap / 0.8 * math.pi) * 3
		turn += slap / 0.8 * math.pi * 6
	end

	if v.kind == "cat" then
		if state == "chase" or state == "wander" then
			v.roll += moved.Magnitude / 3.5
		else -- остановился: докручивается мордой вперёд
			v.roll = v.roll % (math.pi * 2)
			v.roll += (0 - v.roll) * (1 - math.exp(-8 * dt))
		end
		tip = -v.roll + v.fall * math.pi + (if state == "slip" then math.sin(now * 14) * 0.3 else 0)
		lift += 3.5
	else
		tip = v.fall * (math.pi / 2) -- падает на спину
		lift += v.fall * 1.2
	end
	v.model:PivotTo(base * CFrame.new(0, lift, 0) * CFrame.Angles(0, turn, lean) * CFrame.Angles(tip, 0, 0))
	v.head.CFrame = CFrame.new(v.pos + Vector3.new(0, Monsters.Height[v.kind] + 1.5 + lift * 0.3, 0))

	-- мяу
	if now > v.talkAt then
		local far = (v.pos - ear).Magnitude
		v.talkAt = now + (if state == "chase" then 2.2 else 5) + math.random() * 2
		if (state ~= "frozen" or slap < 0.2) and far < 110 then
			Sound.play(v.kind, 0.9 * (1 - far / 110) ^ 1.5)
			v.bubble.Enabled = true
			v.hideAt = now + 1.2
		end
	elseif v.hideAt and now > v.hideAt then
		v.bubble.Enabled = false
		v.hideAt = nil
	end
end

function View.step(dt: number, now: number, ear: Vector3)
	local floor = player:GetAttribute("Floor")
	for _, v in views do
		local here = v.node:GetAttribute("Floor") == floor
		v.model.Parent = if here then folder else nil
		if here then
			update(v, dt, now, ear)
		else
			v.pos = v.node:GetAttribute("Pos")
			v.bubble.Enabled = false
		end
	end
end

return View
