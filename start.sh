#!/bin/bash
cd "$(dirname "$0")"
IP=$(ipconfig getifaddr en0 2>/dev/null || ipconfig getifaddr en1 2>/dev/null || echo "IP-tidak-dijumpai")
echo ""
echo "  Invoice Maker — Server Bermula"
echo "  Mac:     http://localhost:8080"
echo "  iPhone:  http://${IP}:8080"
echo "  (Mac & iPhone mesti sama WiFi)"
echo ""
python3 -m http.server 8080 --bind 0.0.0.0
