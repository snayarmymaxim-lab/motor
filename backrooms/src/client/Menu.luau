-- Меню выбора зверушки. Закрытые вещи можно примерить и тут же купить.
local RunService = game:GetService("RunService")
local Shared = game:GetService("ReplicatedStorage"):WaitForChild("Shared")
local Config = require(Shared.Config)
local Animals = require(Shared.Animals)
local Gui = require(script.Parent.Gui)

local Menu = {}
local C = Gui.Colors

function Menu.create(screen, send, price)
	local self = { owned = {} }
	local look = { animal = "pig", color = "pink", acc = "none" }
	local chosen = false -- игрок уже что-то выбирал сам

	local root = Gui.frame(screen, UDim2.fromOffset(760, 430), UDim2.fromScale(0.5, 0.5), Vector2.new(0.5, 0.5), C.panel)
	root.ZIndex = 5
	Gui.label(root, "КОТОСТЬ ИДЁТ", UDim2.fromOffset(280, 44), UDim2.fromOffset(18, 12), { TextColor3 = C.yellow })

	local view = Gui.round(Gui.new("ViewportFrame", {
		Size = UDim2.fromOffset(280, 262), Position = UDim2.fromOffset(18, 62), BackgroundColor3 = Color3.fromRGB(196, 172, 84),
		BorderSizePixel = 0, Ambient = Color3.fromRGB(170, 165, 150), LightColor = Color3.new(1, 1, 1), LightDirection = Vector3.new(-1, -1.5, 1),
	}, root), 14)
	local camera = Gui.new("Camera", { FieldOfView = 40, CFrame = CFrame.lookAt(Vector3.new(0, 2, -9.5), Vector3.new(0, 0.5, 0)) }, view)
	view.CurrentCamera = camera
	local model: Model? = nil
	local buy

	local rows = {}
	local function refresh()
		if model then model:Destroy() end
		model = Animals.model(look)
		;(model :: Model).WorldPivot = CFrame.identity
		;(model :: Model).Parent = view
		for _, r in rows do
			local locked = r.entry.robux and not self.owned[r.product]
			r.button.BackgroundColor3 = if look[r.slot] == r.entry.key then C.green else C.card
			r.button.Text = if locked then r.entry.name .. "\n" .. price(r.product) else r.entry.name
		end
		local need = nil
		for _, r in rows do
			if look[r.slot] == r.entry.key and r.entry.robux and not self.owned[r.product] then need = r end
		end
		buy.Visible = need ~= nil
		if need then
			buy.Text = "Купить «" .. need.entry.name .. "» за " .. price(need.product)
			self.need = need.product
		end
	end

	local function section(title, slot, prefix, list, y)
		Gui.label(root, title, UDim2.fromOffset(200, 24), UDim2.fromOffset(318, y), { TextXAlignment = Enum.TextXAlignment.Left })
		for i, entry in list do
			local col, row = (i - 1) % 4, (i - 1) // 4
			local b = Gui.button(root, entry.name, UDim2.fromOffset(100, 44), UDim2.fromOffset(318 + col * 106, y + 28 + row * 50), C.card, function()
				look[slot] = entry.key
				chosen = true
				refresh()
			end)
			table.insert(rows, { button = b, entry = entry, slot = slot, product = prefix .. entry.key })
		end
	end
	section("Кто ты", "animal", "", Config.Animals, 12)
	section("Цвет", "color", "color_", Config.Colors, 92)
	section("Аксессуар", "acc", "acc_", Config.Accessories, 226)

	buy = Gui.button(root, "", UDim2.fromOffset(280, 40), UDim2.fromOffset(18, 330), C.pink, function()
		send("BuyRobux", self.need)
	end)
	local play
	play = Gui.button(root, "ИГРАТЬ", UDim2.fromOffset(418, 52), UDim2.fromOffset(318, 364), C.green, function()
		root.Visible = false
		self.opened = false
		send("Play", look)
		play.Text = "ГОТОВО"
		self.onClose()
	end)
	Gui.label(root, "5 этажей вниз, без чекпоинтов", UDim2.fromOffset(280, 26), UDim2.fromOffset(18, 384), { TextTransparency = 0.25 })

	local spin = math.pi * 0.15
	RunService.RenderStepped:Connect(function(dt)
		if root.Visible and model then
			spin += dt * 0.9
			model:PivotTo(CFrame.Angles(0, spin, 0))
		end
	end)

	self.root = root
	self.scale = Gui.new("UIScale", {}, root)
	self.opened = true
	self.onClose = function() end
	function self.open()
		root.Visible = true
		self.opened = true
		refresh()
	end
	function self.update(state)
		self.owned = state.owned
		if not chosen then
			look = table.clone(state.look)
		end
		refresh()
	end
	refresh()
	return self
end

return Menu
