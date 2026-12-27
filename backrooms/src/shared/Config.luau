-- ВСЕ НАСТРОЙКИ ИГРЫ ЗДЕСЬ. Меняй цифры и смотри, что будет.
local Config = {}

Config.WalkSpeed = 18
Config.BoostSpeed = 28
Config.JumpPower = 38
Config.WinCoins = 200 -- награда за выход на волю

-- Этажи: 5 (старт) -> 1, потом 0 = воля.
-- speed и sees = множители скорости и чутья монстров на этаже
-- size = размер лабиринта в клетках, loops = доля лишних проходов (меньше = сложнее)
Config.CellSize = 16
Config.WallHeight = 14
Config.Floors = {
	[5] = {
		name = "Жёлтые комнаты", size = 9, loops = 0.4, coin = 1, scares = 5,
		monsters = { "cat" }, speed = 0.75, sees = 0.45,
		wall = Color3.fromRGB(214, 192, 98), floor = Color3.fromRGB(150, 128, 72), ceiling = Color3.fromRGB(222, 214, 176),
		light = Color3.fromRGB(255, 240, 180), ambient = Color3.fromRGB(125, 115, 80), fog = 170,
	},
	[4] = {
		name = "Офис без людей", size = 11, loops = 0.35, coin = 2, scares = 8,
		monsters = { "cat", "goose" }, speed = 0.85, sees = 0.55,
		wall = Color3.fromRGB(150, 165, 160), floor = Color3.fromRGB(70, 82, 92), ceiling = Color3.fromRGB(205, 210, 210),
		light = Color3.fromRGB(215, 240, 255), ambient = Color3.fromRGB(88, 98, 105), fog = 140,
	},
	[3] = {
		name = "Кафельный бассейн", size = 12, loops = 0.3, coin = 3, scares = 11,
		monsters = { "cat", "goose", "starer" }, speed = 0.95, sees = 0.6,
		wall = Color3.fromRGB(165, 215, 220), floor = Color3.fromRGB(70, 150, 170), ceiling = Color3.fromRGB(190, 225, 225),
		light = Color3.fromRGB(170, 240, 255), ambient = Color3.fromRGB(65, 100, 110), fog = 115,
	},
	[2] = {
		name = "Плохая вечеринка", size = 14, loops = 0.28, coin = 4, scares = 15,
		monsters = { "cat", "cat", "goose", "starer" }, speed = 1, sees = 0.65,
		wall = Color3.fromRGB(150, 60, 85), floor = Color3.fromRGB(75, 40, 80), ceiling = Color3.fromRGB(100, 50, 80),
		light = Color3.fromRGB(255, 130, 180), ambient = Color3.fromRGB(85, 50, 70), fog = 95,
	},
	[1] = {
		name = "Почти свет", size = 15, loops = 0.25, coin = 5, scares = 20,
		monsters = { "cat", "cat", "goose", "starer", "starer" }, speed = 1.08, sees = 0.7,
		wall = Color3.fromRGB(70, 72, 82), floor = Color3.fromRGB(42, 42, 48), ceiling = Color3.fromRGB(50, 50, 58),
		light = Color3.fromRGB(255, 190, 120), ambient = Color3.fromRGB(48, 48, 58), fog = 75,
	},
}
Config.FreedomSize = 12

-- speed = обычная скорость, chase = скорость погони, sees = как далеко чует (в клетках)
Config.Monsters = {
	cat = { name = "Котость", speed = 9, chase = 16, sees = 9, reach = 4.6 },
	goose = { name = "Гусь", speed = 8, chase = 25, sees = 7, reach = 3.8 },
	starer = { name = "Смотрун", speed = 6, chase = 21, sees = 9, reach = 3.6 },
	popper = { name = "Выскакун", speed = 8, chase = 15, sees = 8, reach = 4 },
}

-- ТОВАРЫ. id = номер Developer Product с сайта Roblox (0 = ещё не создан).
-- Пока id = 0, в Studio покупка срабатывает бесплатно для теста, а в настоящей игре недоступна.
Config.Items = {
	{ key = "banana", icon = "🍌", name = "Банан", desc = "Кинь: монстр (или кент) поскользнётся", coins = 15, robux = 5, id = 0 },
	{ key = "heart", icon = "💖", name = "Сердечко", desc = "Монстры рядом танцуют 5 секунд", coins = 30, robux = 9, id = 0 },
	{ key = "invis", icon = "👻", name = "Невидимость", desc = "3 секунды тебя не видят", coins = 25, robux = 9, id = 0 },
	{ key = "speed", icon = "⚡", name = "Ускорение", desc = "6 секунд бежишь как угорелый", coins = 25, robux = 9, id = 0 },
	{ key = "loud", icon = "📢", name = "Громкий МЯУ", desc = "Орёт у ВСЕХ на сервере", coins = 120, robux = 15, id = 0 },
}
Config.Undo = { robux = 25, id = 0 } -- отмена смерти на воле

Config.Animals = {
	{ key = "pig", name = "Свинка" },
	{ key = "monkey", name = "Обезьянка" },
	{ key = "duck", name = "Уточка" },
	{ key = "frog", name = "Лягушка" },
}
-- robux = nil: бесплатно
Config.Colors = {
	{ key = "pink", name = "Розовый", color = Color3.fromRGB(255, 160, 185) },
	{ key = "brown", name = "Коричневый", color = Color3.fromRGB(140, 90, 55) },
	{ key = "yellow", name = "Жёлтый", color = Color3.fromRGB(255, 215, 70) },
	{ key = "green", name = "Зелёный", color = Color3.fromRGB(100, 195, 85) },
	{ key = "white", name = "Белый", color = Color3.fromRGB(240, 240, 240) },
	{ key = "gold", name = "Золото", color = Color3.fromRGB(255, 190, 30), material = Enum.Material.Metal, robux = 49, id = 0 },
	{ key = "neon", name = "Неон", color = Color3.fromRGB(60, 255, 200), material = Enum.Material.Neon, robux = 49, id = 0 },
	{ key = "ghost", name = "Призрак", color = Color3.fromRGB(190, 220, 255), material = Enum.Material.ForceField, robux = 79, id = 0 },
}
Config.Accessories = {
	{ key = "none", name = "Ничего" },
	{ key = "tophat", name = "Цилиндр", robux = 25, id = 0 },
	{ key = "crown", name = "Корона", robux = 49, id = 0 },
	{ key = "glasses", name = "Крутые очки", robux = 25, id = 0 },
	{ key = "propeller", name = "Пропеллер", robux = 35, id = 0 },
	{ key = "bow", name = "Бантик", robux = 15, id = 0 },
}

-- ЗВУКИ. Впиши "rbxassetid://ЧИСЛО", чтобы поставить свой звук.
-- Если пусто, фразу из Speech произносит встроенный голос Roblox.
Config.Sounds = { cat = "", goose = "", starer = "", popper = "", loud = "", coin = "", death = "" }
Config.Speech = {
	cat = "Meow", goose = "Honk", starer = "Hello there", popper = "Boo!",
	loud = "Meeeeeow! Meow! Meow!", death = "Oops",
}
Config.Bubbles = { cat = "МЯУ!", goose = "ГА-ГА!", starer = "…вижу тебя", popper = "БУ!" }

Config.DeathLines = {
	cat = { "Котость тебя переехала. Мяу.", "Замяукан насмерть", "Ты теперь клубок" },
	goose = { "Гусь оказался быстрее", "Га-га, и до свидания", "Ущипнут" },
	starer = { "Не надо было отворачиваться", "Смотрун досмотрелся", "Ты моргнул" },
	popper = { "Бу! И всё", "Выскочил и слопал" },
}
Config.Signs = {
	"ТУТ ТОЧНО НЕТ КОТА", "ВЫХОД ГДЕ-ТО ТАМ", "НЕ КОРМИТЬ ГУСЯ", "ОБЕД С 13 ДО НИКОГДА",
	"ТЫ УЖЕ ТУТ БЫЛ", "ОСТОРОЖНО: МЯУ", "БАНАНЫ СПАСАЮТ ЖИЗНИ", "НЕ ОБОРАЧИВАЙСЯ", "Я В ДОМИКЕ",
}

function Config.find(list, key)
	for _, entry in list do
		if entry.key == key then
			return entry
		end
	end
	return nil
end

-- Все товары за робуксы одним списком: { ["item_banana"] = запись, ... }
Config.Products = { undo = Config.Undo }
for prefix, list in { item_ = Config.Items, color_ = Config.Colors, acc_ = Config.Accessories } :: { [string]: any } do
	for _, entry in list do
		if entry.robux then
			Config.Products[prefix .. entry.key] = entry
		end
	end
end

return Config
