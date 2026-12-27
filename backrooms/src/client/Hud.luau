-- Экран игры: монеты, этаж, карманы, магазин, сообщения
local TweenService = game:GetService("TweenService")
local Shared = game:GetService("ReplicatedStorage"):WaitForChild("Shared")
local Config = require(Shared.Config)
local Gui = require(script.Parent.Gui)

local Hud = {}
local C = Gui.Colors
local MID = Vector2.new(0.5, 0.5)

function Hud.create(screen, send, price, useItem, openMenu)
	local self = {}
	local hud = Gui.new("Frame", { Size = UDim2.fromScale(1, 1), BackgroundTransparency = 1, Visible = false }, screen)
	self.root = hud

	-- верх: этаж и расстояние до выхода
	local top = Gui.frame(hud, UDim2.fromOffset(300, 58), UDim2.new(0.5, 0, 0, 8), Vector2.new(0.5, 0), C.panel, 0.25)
	local floorText = Gui.label(top, "", UDim2.new(1, -20, 0, 28), UDim2.fromOffset(10, 4), { TextColor3 = C.yellow })
	local exitText = Gui.label(top, "", UDim2.new(1, -20, 0, 20), UDim2.fromOffset(10, 33))

	-- слева: монеты, магазин, скин
	local left = Gui.new("Frame", { Size = UDim2.fromOffset(120, 140), Position = UDim2.new(0, 10, 0.3, 0), BackgroundTransparency = 1 }, hud)
	local coins = Gui.label(Gui.frame(left, UDim2.fromOffset(120, 42), UDim2.new(), Vector2.zero, C.panel, 0.25),
		"🪙 0", UDim2.new(1, -16, 1, -10), UDim2.fromOffset(8, 5), { TextColor3 = C.yellow })
	local shop
	Gui.button(left, "Магазин", UDim2.fromOffset(120, 42), UDim2.fromOffset(0, 50), C.green, function()
		shop.Visible = not shop.Visible
	end)
	Gui.button(left, "Скин", UDim2.fromOffset(120, 38), UDim2.fromOffset(0, 100), C.card, openMenu)

	-- низ: карманы
	local count = #Config.Items
	local bar = Gui.new("Frame", {
		Size = UDim2.fromOffset(count * 66, 62), Position = UDim2.new(0.5, 0, 1, -10), AnchorPoint = Vector2.new(0.5, 1), BackgroundTransparency = 1,
	}, hud)
	local slots = {}
	for i, item in Config.Items do
		local b = Gui.button(bar, item.icon, UDim2.fromOffset(60, 60), UDim2.fromOffset((i - 1) * 66 + 3, 0), C.panel, function()
			useItem(item.key)
		end)
		b.BackgroundTransparency = 0.15
		slots[item.key] = {
			button = b,
			count = Gui.label(b, "0", UDim2.fromOffset(24, 20), UDim2.new(1, -20, 1, -17), { TextStrokeTransparency = 0.3 }),
		}
		Gui.label(b, tostring(i), UDim2.fromOffset(14, 14), UDim2.fromOffset(-3, -2), { TextTransparency = 0.4 })
	end

	-- магазин
	shop = Gui.frame(hud, UDim2.fromOffset(520, 66 + count * 60), UDim2.fromScale(0.5, 0.48), MID, C.panel)
	shop.Visible = false
	shop.ZIndex = 4
	Gui.label(shop, "Магазин приколов", UDim2.fromOffset(300, 36), UDim2.fromOffset(16, 10), { TextColor3 = C.yellow, TextXAlignment = Enum.TextXAlignment.Left })
	Gui.button(shop, "X", UDim2.fromOffset(38, 38), UDim2.new(1, -48, 0, 10), C.pink, function()
		shop.Visible = false
	end)
	local prices = {}
	for i, item in Config.Items do
		local row = Gui.frame(shop, UDim2.new(1, -24, 0, 54), UDim2.fromOffset(12, 2 + i * 60 - 4), Vector2.zero, C.card)
		Gui.label(row, item.icon, UDim2.fromOffset(42, 42), UDim2.fromOffset(6, 6))
		Gui.label(row, item.name, UDim2.fromOffset(230, 25), UDim2.fromOffset(56, 4), { TextXAlignment = Enum.TextXAlignment.Left })
		Gui.label(row, item.desc, UDim2.fromOffset(240, 18), UDim2.fromOffset(56, 30), { TextXAlignment = Enum.TextXAlignment.Left, TextTransparency = 0.25 })
		local byCoins = Gui.button(row, "🪙 " .. item.coins, UDim2.fromOffset(88, 40), UDim2.new(1, -188, 0, 7), C.green, function()
			send("BuyCoins", item.key)
		end)
		local byRobux = Gui.button(row, "", UDim2.fromOffset(88, 40), UDim2.new(1, -95, 0, 7), C.pink, function()
			send("BuyRobux", "item_" .. item.key)
		end)
		prices[item.key] = { coins = byCoins, robux = byRobux, cost = item.coins }
	end

	-- сообщения
	local note = Gui.label(top, "", UDim2.fromOffset(560, 36), UDim2.new(0.5, 0, 0, 70), { AnchorPoint = Vector2.new(0.5, 0), TextStrokeTransparency = 0.4 })
	local noteId = 0
	function self.notify(text: string)
		noteId += 1
		local id = noteId
		note.Text = text
		task.delay(3.5, function()
			if id == noteId then note.Text = "" end
		end)
	end

	-- отмена смерти
	local undo = Gui.frame(hud, UDim2.fromOffset(420, 120), UDim2.new(0.5, 0, 0.7, 0), MID, C.panel)
	undo.Visible = false
	local undoText = Gui.label(undo, "", UDim2.new(1, -24, 0, 40), UDim2.fromOffset(12, 10))
	local tokens = 0
	local undoYes = Gui.button(undo, "", UDim2.fromOffset(250, 48), UDim2.fromOffset(12, 60), C.pink, function()
		send("Undo")
	end)
	Gui.button(undo, "Не надо", UDim2.fromOffset(134, 48), UDim2.fromOffset(274, 60), C.card, function()
		undo.Visible = false
	end)
	local undoId = 0
	function self.offerUndo(seconds: number)
		undoId += 1
		local id = undoId
		undo.Visible = true
		undoYes.Text = if tokens > 0 then "Отменить (есть " .. tokens .. ")" else "Отменить за " .. price("undo")
		task.spawn(function()
			for left = seconds, 1, -1 do
				if id ~= undoId then return end
				undoText.Text = "Вернуться на волю? " .. left .. " с"
				task.wait(1)
			end
			if id == undoId then undo.Visible = false end
		end)
	end
	function self.hideUndo()
		undoId += 1
		undo.Visible = false
	end

	function self.update(state)
		tokens = state.undo
		coins.Text = "🪙 " .. state.coins
		for _, item in Config.Items do
			local have = state.items[item.key] or 0
			slots[item.key].count.Text = tostring(have)
			slots[item.key].button.TextTransparency = if have > 0 then 0 else 0.6
			prices[item.key].robux.Text = price("item_" .. item.key)
			prices[item.key].coins.BackgroundColor3 = if state.coins >= item.coins then C.green else Color3.fromRGB(110, 110, 105)
		end
	end

	function self.setFloor(n: number)
		self.floor = n
		floorText.Text = if n == 0 then "ВОЛЯ" else "Этаж " .. n .. ": " .. Config.Floors[n].name
		exitText.Text = if n == 0 then "Тут всё бесплатно" else ""
	end
	function self.setExit(dist: number)
		exitText.Text = "До выхода " .. dist .. " шагов"
	end
	function self.openShop()
		shop.Visible = true
	end
	function self.toggleShop()
		shop.Visible = not shop.Visible
	end

	-- каждый блок масштабируется сам, вокруг своей точки привязки
	local scales = {}
	for _, block in { top, left, bar, shop, undo } do
		table.insert(scales, Gui.new("UIScale", {}, block))
	end
	function self.scale(value: number)
		for _, s in scales do s.Scale = value end
	end

	-- большой текст по центру (победа, новый этаж)
	local big = Gui.label(hud, "", UDim2.fromScale(0.8, 0.16), UDim2.fromScale(0.5, 0.32), { AnchorPoint = MID, TextStrokeTransparency = 0, TextTransparency = 1 })
	function self.big(text: string, color: Color3?)
		big.Text = text
		big.TextColor3 = color or C.yellow
		big.TextTransparency = 0
		big.TextStrokeTransparency = 0.2
		TweenService:Create(big, TweenInfo.new(1, Enum.EasingStyle.Quad, Enum.EasingDirection.In, 0, false, 1.4), { TextTransparency = 1, TextStrokeTransparency = 1 }):Play()
	end
	return self
end

return Hud
