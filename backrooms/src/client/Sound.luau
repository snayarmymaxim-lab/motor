-- Звуки: свой файл из Config.Sounds, а если его нет, то встроенный голос Roblox.
local SoundService = game:GetService("SoundService")
local Shared = game:GetService("ReplicatedStorage"):WaitForChild("Shared")
local Config = require(Shared.Config)

local Sound = {}
local voices: { [string]: any } = {}

local function voice(key: string): any
	if voices[key] ~= nil then
		return voices[key]
	end
	voices[key] = false
	task.spawn(function()
		local ok, err = pcall(function()
			local tts = Instance.new("AudioTextToSpeech")
			tts.Text = Config.Speech[key]
			tts.Pitch = if key == "cat" or key == "loud" then 6 else -4
			tts.Parent = SoundService
			local out = Instance.new("AudioDeviceOutput")
			out.Parent = tts
			local wire = Instance.new("Wire")
			wire.SourceInstance = tts
			wire.TargetInstance = out
			wire.Parent = tts
			tts:LoadAsync()
			voices[key] = tts
		end)
		if not ok then
			warn("Голос недоступен:", key, err)
		end
	end)
	return false
end

-- volume 0..1 (громкость уже с учётом расстояния)
function Sound.play(key: string, volume: number)
	if volume <= 0.02 then return end
	local id = Config.Sounds[key]
	if id and id ~= "" then
		local s = Instance.new("Sound")
		s.SoundId = id
		s.Volume = volume
		s.PlayOnRemove = false
		s.Parent = SoundService
		s:Play()
		game:GetService("Debris"):AddItem(s, 12)
	elseif Config.Speech[key] then
		local tts = voice(key)
		if tts then
			pcall(function()
				tts.Volume = volume
				tts.TimePosition = 0
				tts:Play()
			end)
		end
	end
end

function Sound.preload()
	for key in Config.Speech do
		if Config.Sounds[key] == "" then
			voice(key)
		end
	end
end

return Sound
