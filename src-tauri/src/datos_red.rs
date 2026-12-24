//! Datos gastados por red y día. El kernel solo tiene un contador por interfaz,
//! que vuelve a cero al reiniciar o al desenchufar el móvil: el servicio de
//! fondo va sumando lo que crece y lo guarda por red, no por interfaz.
use serde::{Deserialize, Serialize};
use std::{collections::BTreeMap, fs, path::{Path, PathBuf}, time::Duration};

/// Bytes recibidos y enviados.
type Bytes = (u64, u64);

#[derive(Serialize, Deserialize, Default)]
struct Registro {
    /// `boot_id` del arranque al que pertenecen las bases.
    arranque: String,
    /// Última lectura por interfaz, con su `ifindex`: al reenchufar, el nombre
    /// se repite pero el índice cambia y el contador empieza de cero.
    base: BTreeMap<String, (u32, u64, u64)>,
    dias: BTreeMap<String, BTreeMap<String, Bytes>>,
}

struct Lectura {
    interfaz: String,
    indice: u32,
    /// `None`: Wi-Fi sin red todavía; se espera a saber a quién apuntarlo.
    red: Option<String>,
    bytes: Bytes,
}

impl Registro {
    fn sumar(&mut self, arranque: &str, dia: &str, lecturas: &[Lectura]) {
        // La primera vez no se sabe de qué día es lo que ya marcaba el kernel.
        let estreno = self.arranque.is_empty();
        if self.arranque != arranque {
            self.base.clear();
            self.arranque = arranque.to_owned();
        }
        for l in lecturas {
            let Some(red) = &l.red else { continue };
            let (rx, tx) = l.bytes;
            let (rx0, tx0) = match self.base.get(&l.interfaz) {
                Some(&(indice, rx0, tx0)) if indice == l.indice => (rx0, tx0),
                _ if estreno => l.bytes,
                _ => (0, 0),
            };
            self.base.insert(l.interfaz.clone(), (l.indice, rx, tx));
            let gastado = self.dias.entry(dia.to_owned()).or_default().entry(red.clone()).or_default();
            gastado.0 += rx.saturating_sub(rx0);
            gastado.1 += tx.saturating_sub(tx0);
        }
        // Dos meses bastan para «este mes» sin que el fichero crezca siempre.
        while self.dias.len() > 62 {
            self.dias.pop_first();
        }
    }

    /// Lo gastado por `red` en los días que empiezan por `prefijo`.
    fn total(&self, red: &str, prefijo: &str) -> Bytes {
        self.dias.iter().filter(|(dia, _)| dia.starts_with(prefijo))
            .filter_map(|(_, redes)| redes.get(red))
            .fold((0, 0), |(rx, tx), b| (rx + b.0, tx + b.1))
    }
}

fn ruta() -> PathBuf {
    PathBuf::from(std::env::var("HOME").unwrap_or_default()).join(".local/share/bookos/datos-red.json")
}

fn cargar() -> Registro {
    fs::read_to_string(ruta()).ok().and_then(|s| serde_json::from_str(&s).ok()).unwrap_or_default()
}

fn guardar(r: &Registro) -> std::io::Result<()> {
    let destino = ruta();
    let tmp = destino.with_extension("tmp");
    fs::create_dir_all(destino.with_file_name(""))?;
    fs::write(&tmp, serde_json::to_vec(r)?)?;
    fs::rename(tmp, destino)
}

fn leer(p: impl AsRef<Path>) -> String {
    fs::read_to_string(p).unwrap_or_default().trim().to_owned()
}

/// Fabricante y modelo del aparato USB que da la red (el móvil, el dock).
fn nombre_usb(interfaz: &Path) -> Option<String> {
    let aparato = fs::canonicalize(interfaz.join("device")).ok()?;
    let aparato = aparato.parent()?;
    let producto = leer(aparato.join("product"));
    (!producto.is_empty()).then(|| format!("{} {producto}", leer(aparato.join("manufacturer"))).trim().to_owned())
}

fn lecturas() -> Vec<Lectura> {
    let ssid = crate::system_client::snapshot()["network"]["ssid"].as_str()
        .filter(|s| !s.is_empty()).map(|s| format!("wifi:{s}"));
    fs::read_dir("/sys/class/net").into_iter().flatten().flatten()
        .map(|e| e.path())
        // Sin `device` son virtuales (lo, VPN): su tráfico ya pasa por una física.
        .filter(|p| p.join("device").exists())
        .filter_map(|p| Some(Lectura {
            interfaz: p.file_name()?.to_str()?.to_owned(),
            indice: leer(p.join("ifindex")).parse().ok()?,
            red: if p.join("wireless").exists() { ssid.clone() } else { Some(red_cable(&p)) },
            bytes: (leer(p.join("statistics/rx_bytes")).parse().ok()?, leer(p.join("statistics/tx_bytes")).parse().ok()?),
        }))
        .collect()
}

fn red_cable(interfaz: &Path) -> String {
    nombre_usb(interfaz).map_or_else(|| "cable".to_owned(), |n| format!("usb:{n}"))
}

/// Fecha local `AAAA-MM-DD`.
fn hoy() -> String {
    // SAFETY: `tm` es una estructura C de enteros y un puntero, válida a cero, y
    // ambas funciones solo escriben en lo que se les pasa.
    let tm = unsafe {
        let ahora = libc::time(std::ptr::null_mut());
        let mut tm: libc::tm = std::mem::zeroed();
        libc::localtime_r(&ahora, &mut tm);
        tm
    };
    format!("{:04}-{:02}-{:02}", tm.tm_year + 1900, tm.tm_mon + 1, tm.tm_mday)
}

fn al_dia(r: &mut Registro) {
    r.sumar(&leer("/proc/sys/kernel/random/boot_id"), &hoy(), &lecturas());
}

/// Lee cada 5 s porque al desenchufar el móvil se pierde lo gastado desde la
/// última lectura; a disco, una vez por minuto. Si el servicio muere entre
/// medias no se pierde nada: la base guardada recupera la diferencia.
pub async fn contar() {
    let mut r = cargar();
    loop {
        for _ in 0..12 {
            al_dia(&mut r);
            tokio::time::sleep(Duration::from_secs(5)).await;
        }
        if let Err(e) = guardar(&r) {
            eprintln!("[datos-red] no se pudo guardar: {e}");
        }
    }
}

/// Lo gastado por una red Wi-Fi (`ssid`) o por la interfaz de cable `iface`.
/// Suma al vuelo lo que el servicio aún no ha escrito; no guarda nada.
#[tauri::command]
pub fn get_data_usage(ssid: Option<String>, iface: Option<String>) -> serde_json::Value {
    let mut r = cargar();
    // Sin registro el servicio no está contando: no hay desde cuándo.
    let desde = r.dias.keys().next().cloned();
    if desde.is_some() {
        al_dia(&mut r);
    }
    let interfaz = iface.filter(|i| !i.contains('/')).map(|i| Path::new("/sys/class/net").join(i));
    let red = match (ssid, &interfaz) {
        (Some(s), _) => format!("wifi:{s}"),
        (None, Some(p)) => red_cable(p),
        (None, None) => return serde_json::Value::Null,
    };
    let nombre = red.strip_prefix("usb:");
    // Solo en USB el contador nace al enchufar; en el resto cuenta desde el arranque.
    let conexion = interfaz.as_deref().filter(|_| nombre.is_some()).map(|p| (
        leer(p.join("statistics/rx_bytes")).parse::<u64>().unwrap_or(0),
        leer(p.join("statistics/tx_bytes")).parse::<u64>().unwrap_or(0),
    ));
    let dia = hoy();
    serde_json::json!({
        "nombre": nombre, "desde": desde, "conexion": conexion,
        "hoy": r.total(&red, &dia), "mes": r.total(&red, &dia[..7]),
    })
}

#[cfg(test)]
mod pruebas {
    use super::*;

    fn movil(indice: u32, rx: u64, tx: u64) -> Vec<Lectura> {
        vec![Lectura { interfaz: "usb0".into(), indice, red: Some("usb:Movil".into()), bytes: (rx, tx) }]
    }

    #[test]
    fn suma_solo_lo_que_crece_y_aguanta_reenchufar_y_reiniciar() {
        let mut r = Registro::default();
        r.sumar("a", "2026-12-24", &movil(3, 1000, 100));
        assert_eq!(r.total("usb:Movil", "2026-12"), (0, 0), "lo anterior al estreno no se cuenta");
        r.sumar("a", "2026-12-24", &movil(3, 1500, 150));
        r.sumar("a", "2026-12-24", &movil(3, 1500, 150));
        assert_eq!(r.total("usb:Movil", "2026-12-24"), (500, 50));
        // Reenchufado: otro índice, y el contador ya va por encima de la base.
        r.sumar("a", "2026-12-25", &movil(4, 2000, 10));
        assert_eq!(r.total("usb:Movil", "2026-12-25"), (2000, 10));
        // Reinicio con el mismo índice.
        r.sumar("b", "2027-01-01", &movil(4, 30, 3));
        assert_eq!(r.total("usb:Movil", "2027-01"), (30, 3));
        assert_eq!(r.total("usb:Movil", "2026-12"), (2500, 60));
    }

    #[test]
    fn wifi_sin_red_conocida_espera_a_saberla() {
        let wifi = |red: Option<&str>, rx| vec![Lectura { interfaz: "wlo1".into(), indice: 2, red: red.map(str::to_owned), bytes: (rx, 0) }];
        let mut r = Registro { arranque: "a".into(), ..Default::default() };
        r.sumar("a", "2026-12-24", &wifi(None, 70));
        r.sumar("a", "2026-12-24", &wifi(Some("wifi:Casa"), 100));
        assert_eq!(r.total("wifi:Casa", "2026-12"), (100, 0));
    }
}
