-- Помощник: лепит модельки из простых деталей.
local Build = {}

export type Look = { material: Enum.Material?, transparency: number?, name: string? }

function Build.part(parent: Instance, kind: string, size: Vector3, cf: CFrame, color: Color3, look: Look?): BasePart
	local p: any
	if kind == "wedge" then
		p = Instance.new("WedgePart")
	else
		p = Instance.new("Part")
		if kind == "cylinder" then -- ось цилиндра смотрит вдоль X
			p.Shape = Enum.PartType.Cylinder
		elseif kind == "ball" then -- эллипсоид любого размера
			local mesh = Instance.new("SpecialMesh")
			mesh.MeshType = Enum.MeshType.Sphere
			mesh.Parent = p
		end
	end
	p.Name = if look and look.name then look.name else kind
	p.Size = size
	p.CFrame = cf
	p.Color = color
	p.Material = if look and look.material then look.material else Enum.Material.SmoothPlastic
	p.Transparency = if look and look.transparency then look.transparency else 0
	p.TopSurface = Enum.SurfaceType.Smooth
	p.BottomSurface = Enum.SurfaceType.Smooth
	p.Anchored = true
	p.CanCollide = false
	p.CanTouch = false
	p.CanQuery = false
	p.CastShadow = false
	p.Parent = parent
	return p
end

return Build
