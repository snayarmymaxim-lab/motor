-- Мини-имитация движка Roblox поверх Lune: хватает, чтобы выполнить настоящий код игры.
local roblox = require("@lune/roblox")
local luau = require("@lune/luau")
local fs = require("@lune/fs")
local process = require("@lune/process")
local V3, CF = roblox.Vector3, roblox.CFrame

local E = { clock = 100, tasks = {}, warnings = {}, server = true, studio = true }

local function signal()
	local s = { list = {} }
	function s:Connect(fn)
		local c = { fn = fn }
		s.list[c] = true
		function c:Disconnect() s.list[c] = nil end
		return c
	end
	function s:Fire(...)
		for c in table.clone(s.list) do E.spawn(c.fn, ...) end
	end
	function s:Wait() return coroutine.yield("signal", s) end
	return s
end
E.signal = signal

local function resume(co, ...)
	local r = table.pack(coroutine.resume(co, ...))
	if not r[1] then error(tostring(r[2]) .. "\n" .. debug.traceback(co), 0) end
	if coroutine.status(co) == "suspended" then
		if r[2] == "wait" then table.insert(E.tasks, { at = E.clock + r[3], co = co })
		else
			local c; c = r[3]:Connect(function(...) c:Disconnect(); resume(co, ...) end)
		end
	end
end
function E.spawn(fn, ...)
	resume(coroutine.create(fn), ...)
end
function E.advance(dt)
	E.clock += dt
	local due = {}
	for i = #E.tasks, 1, -1 do
		if E.tasks[i].at <= E.clock then table.insert(due, 1, table.remove(E.tasks, i)) end
	end
	for _, t in due do
		if t.co then resume(t.co, 0) else E.spawn(t.fn, table.unpack(t.args)) end
	end
end
local task = {
	spawn = E.spawn,
	wait = function(t) return coroutine.yield("wait", t or 0.03) end,
	delay = function(t, fn, ...) table.insert(E.tasks, { at = E.clock + t, fn = fn, args = { ... } }) end,
}

-- Классы и свойства берём из официального списка API (globalTypes.d.luau от luau-lsp)
local classes = {}
do
	local current
	for line in fs.readFile(process.env.ROBLOX_API):gmatch("[^\n]+") do
		local name, parent = line:match("^declare %a+ ?%a* ([%w_]+) extends ([%w_]+)")
		if not name then name = line:match("^declare class ([%w_]+)") or line:match("^declare extern type ([%w_]+)") end
		if name then
			current = { parent = parent, members = {} }
			classes[name] = current
		elseif line:sub(1, 3) == "end" then current = nil
		elseif current then
			local fn = line:match("^%s+function ([%w_]+)")
			local key, kind = line:match("^%s+read ([%w_]+): (.+)$")
			if not key then key, kind = line:match("^%s+([%w_]+): (.+)$") end
			if fn then current.members[fn] = "function" elseif key then current.members[key] = kind end
		end
	end
	assert(classes.BasePart and classes.BasePart.members.CFrame, "не разобрал список API")
end
local function member(class, name)
	while class do
		local c = classes[class]
		if not c then return nil end
		if c.members[name] then return c.members[name] end
		class = c.parent
	end
	return nil
end
local function isA(class, want)
	while class do
		if class == want then return true end
		class = classes[class] and classes[class].parent
	end
	return false
end

local methods, defaults = {}, {}
local function method(class, name, fn) methods[class .. "." .. name] = fn end
local function inherited(t, class, name)
	while class do
		local v = t[class .. "." .. name]
		if v ~= nil then return v end
		class = classes[class] and classes[class].parent
	end
	return nil
end
local zero = {
	number = 0, string = "", boolean = false, ContentId = "",
	Vector3 = V3.zero, CFrame = CF.new(), Color3 = roblox.Color3.new(), UDim2 = roblox.UDim2.new(), Vector2 = roblox.Vector2.zero,
}
local typeOf = roblox.typeof or typeof
local Inst = {}
local function kids(i) return rawget(i, "_kids") end
function Inst.__index(i, name)
	local class, props = rawget(i, "_class"), rawget(i, "_props")
	if name == "ClassName" then return class end
	if name == "Parent" then return rawget(i, "_parent") end
	if name == "Position" and isA(class, "BasePart") then return props.CFrame and props.CFrame.Position or V3.zero end
	if name == "WorldPivot" and isA(class, "Model") then return i:GetPivot() end
	if props[name] ~= nil then return props[name] end
	local kind = member(class, name)
	if kind == "function" then
		local fn = inherited(methods, class, name)
		if not fn then error("имитация не знает метод " .. class .. ":" .. name, 2) end
		return fn
	elseif kind then
		if kind:find("RBXScriptSignal") then props[name] = signal() return props[name] end
		local d = inherited(defaults, class, name)
		if d ~= nil then return d end
		return zero[kind]
	end
	for _, c in kids(i) do if c.Name == name then return c end end
	error(name .. " is not a valid member of " .. class .. " " .. tostring(props.Name), 2)
end
function Inst.__newindex(i, name, value)
	local class, props = rawget(i, "_class"), rawget(i, "_props")
	if name == "Parent" then
		if rawget(i, "_dead") then error("Parent заблокирован: объект уничтожен", 2) end
		local old = rawget(i, "_parent")
		if old == value then return end
		if old then table.remove(kids(old), table.find(kids(old), i)) end
		rawset(i, "_parent", value)
		if value then
			table.insert(kids(value), i)
			local s = rawget(value, "_props").ChildAdded
			if s then s:Fire(i) end
		end
		return
	end
	local kind = member(class, name)
	if not kind or kind == "function" then error(name .. " is not a valid member of " .. class, 2) end
	if zero[kind] ~= nil and kind ~= "ContentId" and typeOf(value) ~= kind then error(class .. "." .. name .. ": нужен " .. kind .. ", а дали " .. typeOf(value), 2) end
	if kind:sub(1, 4) == "Enum" and typeOf(value) ~= "EnumItem" then error(class .. "." .. name .. ": нужен " .. kind, 2) end
	if typeOf(value) == "number" and value ~= value then error("NaN в " .. name, 2) end
	if typeOf(value) == "Vector3" and value.X ~= value.X then error("NaN в " .. name, 2) end
	if name == "Position" and isA(class, "BasePart") then
		props.CFrame = CF.new(value) * (props.CFrame or CF.new()).Rotation
	elseif name == "WorldPivot" then rawset(i, "_pivot", value)
	elseif name == "Character" then
		props.Character = value
		i.CharacterAdded:Fire(value)
	else props[name] = value end
end
function Inst.__tostring(i) return i.Name end
local function new(class)
	assert(classes[class], "нет класса " .. tostring(class))
	return setmetatable({ _class = class, _props = { Name = class }, _kids = {}, _attrs = {} }, Inst)
end
E.new = new

defaults["Humanoid.Health"] = 100
defaults["Camera.ViewportSize"] = roblox.Vector2.new(1280, 720)
defaults["BasePart.Size"] = V3.new(4, 1, 2)
defaults["BasePart.CanCollide"] = true
defaults["GuiObject.Visible"] = true
defaults["DataModel.JobId"] = "job"

local I = "Instance"
if classes.Object then I = "Object" end
method(I, "IsA", function(i, c) return isA(rawget(i, "_class"), c) end)
method("Instance", "GetChildren", function(i) return table.clone(kids(i)) end)
local function descend(i, out) for _, c in kids(i) do table.insert(out, c) descend(c, out) end return out end
method("Instance", "GetDescendants", function(i) return descend(i, {}) end)
method("Instance", "FindFirstChild", function(i, n) for _, c in kids(i) do if c.Name == n then return c end end return nil end)
method("Instance", "FindFirstChildOfClass", function(i, n) for _, c in kids(i) do if c.ClassName == n then return c end end return nil end)
method("Instance", "Destroy", function(i)
	for _, c in table.clone(kids(i)) do c:Destroy() end
	i.Parent = nil
	rawset(i, "_dead", true)
end)
method("Instance", "GetAttribute", function(i, n) return rawget(i, "_attrs")[n] end)
method("Instance", "SetAttribute", function(i, n, v)
	assert(typeOf(v) ~= "Instance" and type(v) ~= "table", "плохой атрибут")
	local attrs = rawget(i, "_attrs")
	if attrs[n] == v then return end
	attrs[n] = v
	local s = rawget(i, "_props")["@" .. n]
	if s then s:Fire() end
end)
method("Instance", "GetAttributeChangedSignal", function(i, n)
	local props = rawget(i, "_props")
	props["@" .. n] = props["@" .. n] or signal()
	return props["@" .. n]
end)
method(I, "GetPropertyChangedSignal", signal)
method("Instance", "GetFullName", function(i) return i.Name end)
method("Instance", "WaitForChild", function(i, name, limit)
	for _ = 1, (limit or 5) * 20 do
		local c = i:FindFirstChild(name)
		if c then return c end
		task.wait(0.05)
	end
	error("нет " .. name .. " в " .. i.Name)
end)
method("ServiceProvider", "GetService", function(g, name)
	for _, c in kids(g) do if c.ClassName == name then return c end end
	local s = new(name)
	s.Parent = g
	return s
end)
method("BasePart", "SetNetworkOwner", function(p) assert(descend(E.game, {}) and p:IsA("BasePart")) end)
local function pivot(m)
	return if m.PrimaryPart then m.PrimaryPart.CFrame else (rawget(m, "_pivot") or CF.new())
end
method("PVInstance", "GetPivot", pivot)
method("PVInstance", "PivotTo", function(m, cf)
	assert(cf.X == cf.X and cf.RightVector.X == cf.RightVector.X, "NaN в PivotTo")
	local move = cf * pivot(m):Inverse()
	for _, p in m:GetDescendants() do
		if p:IsA("BasePart") then p.CFrame = move * p.CFrame end
	end
	rawset(m, "_pivot", cf)
end)
method("Players", "GetPlayers", function(p) return p:GetChildren() end)
method("Players", "GetPlayerByUserId", function(p, id) for _, x in p:GetChildren() do if x.UserId == id then return x end end return nil end)
method("RunService", "IsStudio", function() return E.studio end)
method("RunService", "BindToRenderStep", function(_, _, _, fn) E.render = fn end)
method("DataModel", "BindToClose", function() end)
method("StarterGui", "SetCoreGuiEnabled", function() end)
method("Humanoid", "ChangeState", function() end)
method("Debris", "AddItem", function(_, i, t) task.delay(t, function() i:Destroy() end) end)
method("AudioTextToSpeech", "LoadAsync", function() end); method("AudioTextToSpeech", "Play", function() E.spoken = (E.spoken or 0) + 1 end)
method("Sound", "Play", function() end)
method("MarketplaceService", "PromptProductPurchase", function(_, _, id) E.prompted = id end)
method("TweenService", "Create", function(_, i, _, props) return { Play = function() for k, v in props do i[k] = v end end } end)
-- луч против стен карты
E.boxes = {}
method("Workspace", "Raycast", function(_, from, dir)
	local best
	for _, b in E.boxes do
		local lo, hi, t0, t1 = b[1], b[2], 0, 1
		for _, a in { "X", "Y", "Z" } do
			if math.abs(dir[a]) < 1e-6 then
				if from[a] < lo[a] or from[a] > hi[a] then t0 = 2 end
			else
				local p, q = (lo[a] - from[a]) / dir[a], (hi[a] - from[a]) / dir[a]
				t0, t1 = math.max(t0, math.min(p, q)), math.min(t1, math.max(p, q))
			end
		end
		if t0 <= t1 and (not best or t0 < best) then best = t0 end
	end
	return best and { Distance = best * dir.Magnitude }
end)
-- сеть
E.sent = {}
method("RemoteEvent", "FireClient", function(r, player, ...) table.insert(E.sent, { player, ... }); if E.client then r.OnClientEvent:Fire(...) end end)
method("RemoteEvent", "FireAllClients", function(r, ...) table.insert(E.sent, { "all", ... }); if E.client then r.OnClientEvent:Fire(...) end end)
method("RemoteEvent", "FireServer", function(r, ...) r.OnServerEvent:Fire(E.client, ...) end)
method("UnreliableRemoteEvent", "FireServer", function(r, ...) r.OnServerEvent:Fire(E.client, ...) end)
-- хранилище
E.db, E.dbFails = {}, false
method("DataStoreService", "GetDataStore", function()
	return { UpdateAsync = function(_, key, fn)
		if E.dbFails then error("datastore down") end
		local function copy(x) if type(x) ~= "table" then return x end local o = {} for k, v in x do o[k] = copy(v) end return o end
		local new = fn(copy(E.db[key]))
		if new ~= nil then E.db[key] = copy(new) end
	end }
end)

function E.load(path)
	local place = roblox.deserializePlace(fs.readFile(path))
	local game = new("DataModel")
	E.game = game
	local function copy(from, parent)
		for _, c in from:GetChildren() do
			local i = new(c.ClassName)
			i.Name = c.Name
			if c.ClassName:find("Script$") then i.Source = c.Source end
			i.Parent = parent
			copy(c, i)
		end
	end
	copy(place, game)
	local workspace = game:GetService("Workspace")
	workspace.CurrentCamera = new("Camera")
	local cache = {}
	local env
	local function run(mod)
		local fn = luau.load((mod.Source:gsub("%-%-!%a+", "")), { debugName = mod.Parent.Name .. "/" .. mod.Name, environment = setmetatable({ script = mod }, { __index = env }), injectGlobals = false })
		return fn()
	end
	env = {
		game = game,
		workspace = workspace, task = task,
		Instance = { new = new },
		require = function(mod)
			if cache[mod] == nil then cache[mod] = run(mod) end
			return cache[mod]
		end,
		os = setmetatable({ clock = function() return E.clock end, time = function() return 1e9 + math.floor(E.clock) end }, { __index = os }),
		warn = function(...) table.insert(E.warnings, table.concat({ ... }, " ")) end,
	}
	for _, name in { "Vector3", "Vector2", "CFrame", "Color3", "UDim", "UDim2", "Enum", "RaycastParams" , "TweenInfo" } do env[name] = roblox[name] end
	env.RaycastParams = { new = function() return {} end }
	env.TweenInfo = { new = function() return {} end }
	for _, name in { "math", "table", "string", "coroutine", "pairs", "ipairs", "type", "tostring", "tonumber", "pcall", "error", "assert", "select", "setmetatable", "getmetatable", "print", "next", "unpack" } do
		env[name] = (({ math = math, table = table, string = string, coroutine = coroutine, pairs = pairs, ipairs = ipairs, type = type, tostring = tostring, tonumber = tonumber, pcall = pcall, error = error, assert = assert, select = select, setmetatable = setmetatable, getmetatable = getmetatable, print = print, next = next, unpack = table.unpack }) :: any)[name]
	end
	env.typeof = roblox.typeof or typeof
	E.run = function(mod) E.spawn(function() run(mod) end) end
	E.require = env.require
	return game
end

return E
