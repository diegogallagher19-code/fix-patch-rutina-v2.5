#!/bin/bash
# Doble clic (Mac) o "bash iniciar-mac-linux.command" (Linux) para levantar
# la app en un servidor local y abrirla en el navegador.
cd "$(dirname "$0")"

PORT=8080

( sleep 1 && (open "http://localhost:$PORT" 2>/dev/null || xdg-open "http://localhost:$PORT" 2>/dev/null) ) &

echo "Iniciando Mi Rutina en http://localhost:$PORT ..."
echo "Deja esta ventana abierta mientras uses la app. Ctrl+C para cerrar."

if command -v python3 >/dev/null 2>&1; then
    python3 -m http.server "$PORT"
elif command -v npx >/dev/null 2>&1; then
    npx --yes serve -l "$PORT" .
else
    echo "No encontré python3 ni npx/node instalados. Instala Python 3 (python.org) e intenta de nuevo."
    read -p "Presiona Enter para salir..."
fi
