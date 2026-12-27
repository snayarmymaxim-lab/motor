-- Чистая логика лабиринта: генерация, поиск пути, прямая видимость.
-- Клетки нумеруются 1..size*size, индекс = (z-1)*size + x.
local Maze = {}

local function makeRng(seed: number)
	local s = seed % 2147483647
	if s <= 0 then s += 2147483646 end
	return function(n: number): number
		s = (s * 48271) % 2147483647
		return s % n + 1
	end
end
Maze.rng = makeRng

function Maze.index(m, x: number, z: number): number
	return (z - 1) * m.size + x
end

function Maze.coords(m, i: number): (number, number)
	return (i - 1) % m.size + 1, (i - 1) // m.size + 1
end

-- Открыт ли проход между соседними клетками a и b
function Maze.passable(m, a: number, b: number): boolean
	if a > b then a, b = b, a end
	if b - a == 1 and a % m.size ~= 0 then return m.east[a] end
	if b - a == m.size then return m.south[a] end
	return false
end

function Maze.neighbors(m, i: number): { number }
	local out = {}
	for _, j in { i + 1, i + m.size, i - 1, i - m.size } do
		if j >= 1 and j <= m.size * m.size and Maze.passable(m, i, j) then
			table.insert(out, j)
		end
	end
	return out
end

-- Поиск в ширину: расстояния и откуда пришли
function Maze.flood(m, from: number): ({ [number]: number }, { [number]: number })
	local dist, prev = { [from] = 0 }, {}
	local queue, head = { from }, 1
	while queue[head] do
		local i = queue[head]
		head += 1
		for _, j in Maze.neighbors(m, i) do
			if not dist[j] then
				dist[j] = dist[i] + 1
				prev[j] = i
				table.insert(queue, j)
			end
		end
	end
	return dist, prev
end

-- Первый шаг на пути from -> to (prev получен из flood(from))
function Maze.firstStep(prev: { [number]: number }, from: number, to: number): number
	local i = to
	while prev[i] and prev[i] ~= from do
		i = prev[i]
	end
	return i
end

-- Видно ли по прямому коридору
function Maze.corridor(m, a: number, b: number): boolean
	if a == b then return true end
	local ax, az = Maze.coords(m, a)
	local bx, bz = Maze.coords(m, b)
	if ax ~= bx and az ~= bz then return false end
	local step = if ax == bx then m.size * math.sign(bz - az) else math.sign(bx - ax)
	while a ~= b do
		if not Maze.passable(m, a, a + step) then return false end
		a += step
	end
	return true
end

function Maze.generate(seed: number, size: number, loops: number)
	local rnd = makeRng(seed)
	local total = size * size
	local m = { size = size, east = table.create(total, false), south = table.create(total, false), start = 1, exit = total }

	local seen, stack = { [1] = true }, { 1 }
	while #stack > 0 do
		local i = stack[#stack]
		local x, z = Maze.coords(m, i)
		local options = {}
		if x < size and not seen[i + 1] then table.insert(options, i + 1) end
		if x > 1 and not seen[i - 1] then table.insert(options, i - 1) end
		if z < size and not seen[i + size] then table.insert(options, i + size) end
		if z > 1 and not seen[i - size] then table.insert(options, i - size) end
		if #options == 0 then
			table.remove(stack)
		else
			local j = options[rnd(#options)]
			local low = math.min(i, j)
			if math.abs(i - j) == 1 then m.east[low] = true else m.south[low] = true end
			seen[j] = true
			table.insert(stack, j)
		end
	end

	-- лишние проходы, чтобы можно было убегать кругами
	for i = 1, total do
		local x, z = Maze.coords(m, i)
		if x < size and rnd(1000) <= loops * 1000 then m.east[i] = true end
		if z < size and rnd(1000) <= loops * 1000 then m.south[i] = true end
	end
	-- пара открытых залов 3x3
	for _ = 1, size // 5 do
		local cx, cz = rnd(size - 2), rnd(size - 2)
		for dx = 0, 2 do
			for dz = 0, 2 do
				local i = Maze.index(m, cx + dx, cz + dz)
				if dx < 2 then m.east[i] = true end
				if dz < 2 then m.south[i] = true end
			end
		end
	end

	-- выход в самой дальней клетке
	local dist = Maze.flood(m, m.start)
	for i = 1, total do
		if dist[i] > dist[m.exit] then m.exit = i end
	end
	m.dist = dist
	return m
end

function Maze.open(size: number)
	local total = size * size
	local m = { size = size, east = table.create(total, true), south = table.create(total, true), start = 1, exit = 0 }
	return m
end

return Maze
