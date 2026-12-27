#!/bin/sh
# Нужны rojo и lune в PATH
cd "$(dirname "$0")/.." && rojo build -o Backrooms.rbxl && lune run tests/smoke.luau
