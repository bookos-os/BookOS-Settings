#!/bin/bash

LIMIT_FILE="/etc/bookos/charge_limit"
CSV="/var/log/bookos/battery.csv"

LIMIT=$(cat "$LIMIT_FILE" 2>/dev/null)
[[ "$LIMIT" =~ ^([5-9][0-9]|100)$ ]] || LIMIT=80

BAT=""
for b in BAT0 BAT1 BATT BAT; do
    ruta="/sys/class/power_supply/$b"
    if [ -r "$ruta/capacity" ]; then
        BAT="$ruta"
        break
    fi
done
[ -z "$BAT" ] && exit 0

LIMIT_PATH="$BAT/charge_control_end_threshold"
[ -w "$LIMIT_PATH" ] || exit 0
LEVEL=$(cat "$BAT/capacity") || exit 0
STATUS=$(cat "$BAT/status") || exit 0
CURRENT=$(cat "$LIMIT_PATH") || exit 0
TARGET=$LIMIT

# Solo se aplazan los últimos cinco puntos. Si falta una previsión o una
# medición de potencia de esta conexión, prima la carga disponible al salir.
ESPERA=$(( LIMIT - 5 ))
if [[ "$LEVEL" =~ ^(0|[1-9][0-9]?|100)$ ]] && (( ESPERA >= 50 && LIMIT < 100 && LEVEL < LIMIT )) &&
   [[ "$STATUS" == Charging || "$STATUS" == Full || "$STATUS" == "Not charging" ]] &&
   [ -r "$CSV" ]; then
    read -r dia hora minuto ahora < <(date '+%u %H %M %s')
    read -r prevista potencia < <(awk -F',' -v dia="$dia" -v ahora="$ahora" '
        NR == 1 { next }
        $5 == "Discharging" { potencia = 0 }
        $5 == "Charging" && $6 > 0 { potencia = $6 }
        $1 == dia && $7 > 0 && $7 < ahora - 86400 && $5 == "Discharging" &&
            (anterior == "Charging" || anterior == "Full" || anterior == "Not charging") {
            desconexiones[n++] = $2 * 60 + $3
        }
        { anterior = $5 }
        END {
            # Una desconexión aislada no establece una rutina.
            if (n < 2) { print -1, potencia + 0; exit }
            for (i = 0; i < n; i++)
                for (j = i + 1; j < n; j++)
                    if (desconexiones[j] < desconexiones[i]) {
                        t = desconexiones[i]; desconexiones[i] = desconexiones[j]; desconexiones[j] = t
                    }
            print desconexiones[int(n/2)], potencia + 0
        }
    ' "$CSV")

    if [[ "$STATUS" == Charging ]]; then
        instantanea=$(cat "$BAT/power_now" 2>/dev/null)
        if ! [[ "$instantanea" =~ ^[1-9][0-9]*$ ]]; then
            corriente=$(cat "$BAT/current_now" 2>/dev/null)
            voltaje=$(cat "$BAT/voltage_now" 2>/dev/null)
            corriente=${corriente#-}
            if [[ "$corriente" =~ ^[1-9][0-9]*$ && "$voltaje" =~ ^[1-9][0-9]*$ ]]; then
                instantanea=$(( corriente * voltaje / 1000000 ))
            fi
        fi
        if [[ "$instantanea" =~ ^[1-9][0-9]*$ ]]; then
            potencia=$instantanea
        fi
    fi

    energia=$(cat "$BAT/energy_full" 2>/dev/null)
    if ! [[ "$energia" =~ ^[1-9][0-9]*$ ]]; then
        carga=$(cat "$BAT/charge_full" 2>/dev/null)
        voltaje_diseno=$(cat "$BAT/voltage_min_design" 2>/dev/null)
        if [[ "$carga" =~ ^[1-9][0-9]*$ && "$voltaje_diseno" =~ ^[1-9][0-9]*$ ]]; then
            energia=$(( carga * voltaje_diseno / 1000000 ))
        fi
    fi

    if [[ "$prevista" =~ ^[0-9]+$ && "$potencia" =~ ^[1-9][0-9]*$ && "$energia" =~ ^[1-9][0-9]*$ ]]; then
        faltan=$(( prevista - 10#$hora * 60 - 10#$minuto ))
        estimados=$(( (energia * (LIMIT - LEVEL) * 60 + 100 * potencia - 1) / (100 * potencia) ))
        # El margen absorbe la caída de potencia al final de la carga. Si ya
        # se reanudó desde la espera, una lectura más rápida no vuelve a pausarla.
        if (( faltan > estimados + 15 && (LEVEL < ESPERA || CURRENT == ESPERA) )); then
            TARGET=$ESPERA
        fi
    fi
fi

if [ "$CURRENT" != "$TARGET" ]; then
    printf '%s\n' "$TARGET" > "$LIMIT_PATH"
    # Algunos firmwares redondean el umbral. Volver al límite habitual evita
    # que un escalón de cinco puntos se convierta en una pausa mucho más baja.
    if [ "$TARGET" != "$LIMIT" ] && [ "$(cat "$LIMIT_PATH")" != "$TARGET" ]; then
        printf '%s\n' "$LIMIT" > "$LIMIT_PATH"
    fi
fi
