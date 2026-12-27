-- Помощники для интерфейса
local Gui = {}

Gui.Font = Enum.Font.GothamBold
Gui.Colors = {
	panel = Color3.fromRGB(38, 34, 28), card = Color3.fromRGB(62, 56, 44), yellow = Color3.fromRGB(255, 212, 71),
	green = Color3.fromRGB(77, 190, 98), pink = Color3.fromRGB(240, 90, 140), text = Color3.fromRGB(255, 248, 225), dark = Color3.fromRGB(35, 30, 20),
}

function Gui.new(class: string, props: { [string]: any }, parent: Instance?): any
	local i: any = Instance.new(class)
	for key, value in props do
		i[key] = value
	end
	i.Parent = parent
	return i
end

function Gui.round(i: Instance, radius: number)
	Gui.new("UICorner", { CornerRadius = UDim.new(0, radius) }, i)
	return i
end

function Gui.frame(parent, size, pos, anchor, color, alpha: number?)
	return Gui.round(Gui.new("Frame", {
		Size = size, Position = pos, AnchorPoint = anchor, BackgroundColor3 = color, BackgroundTransparency = alpha or 0, BorderSizePixel = 0,
	}, parent), 14)
end

function Gui.label(parent, text: string, size, pos, props: { [string]: any }?)
	local l = Gui.new("TextLabel", {
		Size = size, Position = pos, BackgroundTransparency = 1, Font = Gui.Font, TextColor3 = Gui.Colors.text,
		TextScaled = true, Text = text,
	}, nil)
	for key, value in props or {} :: { [string]: any } do
		l[key] = value
	end
	l.Parent = parent
	return l
end

function Gui.button(parent, text: string, size, pos, color, callback)
	local b = Gui.round(Gui.new("TextButton", {
		Size = size, Position = pos, BackgroundColor3 = color, BorderSizePixel = 0, Font = Gui.Font, TextScaled = true,
		TextColor3 = Gui.Colors.text, Text = text, AutoButtonColor = true,
	}, parent), 12)
	Gui.new("UIPadding", { PaddingTop = UDim.new(0, 5), PaddingBottom = UDim.new(0, 5), PaddingLeft = UDim.new(0, 7), PaddingRight = UDim.new(0, 7) }, b)
	b.Activated:Connect(callback)
	return b
end

return Gui
