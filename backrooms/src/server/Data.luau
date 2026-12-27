-- Сохранения. У каждого профиля есть замок, чтобы два сервера не затёрли друг друга.
local DataStoreService = game:GetService("DataStoreService")
local Players = game:GetService("Players")

local Data = {}
local LOCK_LIFE = 180
local SERVER = if game.JobId ~= "" then game.JobId else "studio"
local ok, store = pcall(function()
	return DataStoreService:GetDataStore("BackroomsV1")
end)
local sessions: { [Player]: any } = {}

local function fresh()
	return {
		coins = 0, wins = 0, undo = 0,
		items = { banana = 2, heart = 1 },
		owned = {}, receipts = {},
		look = { animal = "pig", color = "pink", acc = "none" },
	}
end

local function write(player: Player, release: boolean): boolean
	local s = sessions[player]
	if not s or not s.saves then
		return false
	end
	local mine = false
	local good = pcall(function()
		store:UpdateAsync("p" .. player.UserId, function(old)
			old = old or {}
			mine = old.lock == nil or old.lock.server == SERVER
			if not mine then
				return nil -- профиль уже забрал другой сервер
			end
			return { data = s.data, lock = if release then nil else { server = SERVER, time = os.time() } }
		end)
	end)
	return good and mine
end

function Data.load(player: Player)
	local data, loaded = nil, false
	if ok then
		for try = 1, 6 do
			local busy = false
			local good = pcall(function()
				store:UpdateAsync("p" .. player.UserId, function(old)
					old = old or {}
					local lock = old.lock
					busy = lock ~= nil and lock.server ~= SERVER and os.time() - lock.time < LOCK_LIFE and try < 6
					if busy then
						return nil
					end
					old.lock = { server = SERVER, time = os.time() }
					data = old.data
					return old
				end)
			end)
			loaded = good and not busy
			if loaded or not player.Parent then
				break
			end
			task.wait(if game:GetService("RunService"):IsStudio() then 0.2 else 4)
		end
	end
	data = data or {}
	for key, value in fresh() do
		if data[key] == nil then
			data[key] = value
		end
	end
	sessions[player] = { data = data, saves = loaded }
	if not player.Parent then -- вышел, пока грузилось
		Data.release(player)
		return nil
	end
	return data, loaded
end

function Data.get(player: Player): any
	local s = sessions[player]
	return s and s.data
end

function Data.save(player: Player): boolean
	return write(player, false)
end

function Data.release(player: Player)
	write(player, true)
	sessions[player] = nil
end

function Data.start()
	task.spawn(function()
		while task.wait(60) do
			for player in table.clone(sessions) do
				task.spawn(Data.save, player)
			end
		end
	end)
	game:BindToClose(function()
		local left = 0
		for _, player in Players:GetPlayers() do
			if sessions[player] then
				left += 1
				task.spawn(function()
					Data.release(player)
					left -= 1
				end)
			end
		end
		local deadline = os.clock() + 20
		while left > 0 and os.clock() < deadline do
			task.wait(0.1)
		end
	end)
end

return Data
