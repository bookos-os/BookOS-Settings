//! Small, persistent previews: never send multi-megapixel originals to the grid.
use std::{
    collections::{HashMap, HashSet},
    ffi::{OsStr, OsString},
    hash::{Hash, Hasher},
    io::Read,
    path::{Path, PathBuf},
    sync::{Mutex, OnceLock},
    time::Duration,
};
use tokio::{
    process::Command,
    sync::{watch, Semaphore},
};

fn preview_semaphore() -> &'static Semaphore {
    static SEM: OnceLock<Semaphore> = OnceLock::new();
    SEM.get_or_init(|| {
        let cpus = std::thread::available_parallelism().map(|n| n.get()).unwrap_or(4);
        Semaphore::new((cpus / 2).clamp(2, 6))
    })
}

type InflightMap = HashMap<PathBuf, watch::Receiver<Option<Result<String, String>>>>;

fn inflight_map() -> &'static Mutex<InflightMap> {
    static INFLIGHT: OnceLock<Mutex<InflightMap>> = OnceLock::new();
    INFLIGHT.get_or_init(|| Mutex::new(HashMap::new()))
}

struct InflightGuard {
    key: PathBuf,
    tx: Option<watch::Sender<Option<Result<String, String>>>>,
}

impl InflightGuard {
    fn finish(mut self, res: Result<String, String>) -> Result<String, String> {
        if let Ok(mut map) = inflight_map().lock() {
            map.remove(&self.key);
        }
        if let Some(tx) = self.tx.take() {
            let _ = tx.send(Some(res.clone()));
        }
        res
    }
}

impl Drop for InflightGuard {
    fn drop(&mut self) {
        if let Ok(mut map) = inflight_map().lock() {
            map.remove(&self.key);
        }
        if let Some(tx) = self.tx.take() {
            let _ = tx.send(Some(Err("Previsualización cancelada".into())));
        }
    }
}

pub fn preview_cache_dir() -> PathBuf {
    std::env::var_os("XDG_CACHE_HOME")
        .map(PathBuf::from)
        .filter(|p| p.is_absolute())
        .unwrap_or_else(|| PathBuf::from(std::env::var_os("HOME").unwrap_or_default()).join(".cache"))
        .join("bookos-settings/wallpaper-previews-v1")
}

pub fn existing_cache_entries(cache: &Path) -> HashSet<OsString> {
    let Ok(entries) = std::fs::read_dir(cache) else {
        return HashSet::new();
    };
    entries.flatten().map(|e| e.file_name()).collect()
}

fn cache_filename(source: &Path, meta: &std::fs::Metadata, size: u32) -> Result<String, String> {
    let mut hash = std::collections::hash_map::DefaultHasher::new();
    source.hash(&mut hash);
    meta.len().hash(&mut hash);
    meta.modified().map_err(|e| e.to_string())?.hash(&mut hash);
    size.hash(&mut hash);
    Ok(format!("{:016x}.jpg", hash.finish()))
}

pub fn cached_preview_in(
    path: &str,
    hero: bool,
    cache: &Path,
    existing: Option<&HashSet<OsString>>,
) -> Option<String> {
    if path.is_empty() || existing.is_some_and(HashSet::is_empty) {
        return None;
    }
    let source = std::fs::canonicalize(path).ok()?;
    let meta = std::fs::metadata(&source).ok()?;
    let size = if hero { 1280 } else { 480 };
    let name = cache_filename(&source, &meta, size).ok()?;
    let hit = match existing {
        Some(set) => set.contains(OsStr::new(&name)),
        None => cache.join(&name).is_file(),
    };
    hit.then(|| cache.join(&name).to_string_lossy().into_owned())
}

#[derive(Clone, Copy)]
enum SvgLen {
    Px(f64),
    Percent,
    Other,
}

fn parse_svg_len(raw: &str) -> SvgLen {
    let s = raw.trim();
    if s.ends_with('%') {
        return SvgLen::Percent;
    }
    let num = if s.len() >= 2 && s[s.len() - 2..].eq_ignore_ascii_case("px") {
        s[..s.len() - 2].trim_end()
    } else {
        s
    };
    match num.parse::<f64>() {
        Ok(v) if v.is_finite() && v > 0.0 => SvgLen::Px(v),
        _ => SvgLen::Other,
    }
}

fn svg_attr<'a>(tag: &'a str, name: &str) -> Option<&'a str> {
    let bytes = tag.as_bytes();
    let name_bytes = name.as_bytes();
    let mut i = 0;
    while i + name_bytes.len() < bytes.len() {
        if i > 0
            && bytes[i - 1].is_ascii_whitespace()
            && bytes[i..].len() > name_bytes.len()
            && bytes[i..i + name_bytes.len()].eq_ignore_ascii_case(name_bytes)
        {
            let mut j = i + name_bytes.len();
            while j < bytes.len() && bytes[j].is_ascii_whitespace() {
                j += 1;
            }
            if j < bytes.len() && bytes[j] == b'=' {
                j += 1;
                while j < bytes.len() && bytes[j].is_ascii_whitespace() {
                    j += 1;
                }
                if j < bytes.len() && (bytes[j] == b'"' || bytes[j] == b'\'') {
                    let quote = bytes[j];
                    let start = j + 1;
                    if let Some(rel_end) = bytes[start..].iter().position(|&b| b == quote) {
                        return std::str::from_utf8(&bytes[start..start + rel_end]).ok();
                    }
                }
            }
        }
        i += 1;
    }
    None
}

pub(crate) fn svg_dimensions(path: &Path) -> Option<(f64, f64)> {
    let mut file = std::fs::File::open(path).ok()?;
    let mut buf = [0u8; 4096];
    let n = file.read(&mut buf).ok()?;
    let head = String::from_utf8_lossy(&buf[..n]);
    let lower = head.to_ascii_lowercase();
    let start = lower.find("<svg")?;
    let rest = &head[start..];
    let end = rest.find('>')?;
    let tag = &rest[..end + 1];

    let w_attr = svg_attr(tag, "width").map(parse_svg_len);
    let h_attr = svg_attr(tag, "height").map(parse_svg_len);
    if let (Some(SvgLen::Px(w)), Some(SvgLen::Px(h))) = (w_attr, h_attr) {
        return Some((w, h));
    }
    if matches!(w_attr, Some(SvgLen::Other)) || matches!(h_attr, Some(SvgLen::Other)) {
        return None;
    }
    let vb = svg_attr(tag, "viewBox")?;
    let nums: Vec<f64> = vb
        .split(|c: char| c.is_ascii_whitespace() || c == ',')
        .filter(|s| !s.is_empty())
        .filter_map(|s| s.parse::<f64>().ok())
        .collect();
    if nums.len() == 4 && nums[2].is_finite() && nums[3].is_finite() && nums[2] > 0.0 && nums[3] > 0.0 {
        Some((nums[2], nums[3]))
    } else {
        None
    }
}

pub(crate) fn svg_density_for(path: &Path, target: u32) -> Option<String> {
    if !path.extension().is_some_and(|e| e.eq_ignore_ascii_case("svg")) {
        return None;
    }
    let (w, h) = svg_dimensions(path)?;
    let max_dim = w.max(h);
    if max_dim > target as f64 {
        let density = (96.0 * (target as f64) / max_dim).clamp(1.0, 96.0);
        Some(format!("{density:.4}"))
    } else {
        None
    }
}

fn png_dimensions(path: &Path) -> Option<(u32, u32)> {
    let mut file = std::fs::File::open(path).ok()?;
    let mut buf = [0u8; 24];
    file.read_exact(&mut buf).ok()?;
    if &buf[..8] != b"\x89PNG\r\n\x1a\n" || &buf[12..16] != b"IHDR" {
        return None;
    }
    let w = u32::from_be_bytes([buf[16], buf[17], buf[18], buf[19]]);
    let h = u32::from_be_bytes([buf[20], buf[21], buf[22], buf[23]]);
    (w > 0 && h > 0).then_some((w, h))
}

#[tauri::command]
pub async fn wallpaper_preview(path: String, hero: bool) -> Result<String, String> {
    create_preview(path, hero, preview_cache_dir()).await
}

/// Ancho y alto reales: la previa viene reducida y «Normal» los necesita para
/// enseñar la imagen a su tamaño frente a la pantalla.
#[tauri::command]
pub async fn wallpaper_size(path: String) -> Result<(u32, u32), String> {
    let path_clone = path.clone();
    if let Ok(Some(dims)) = tokio::task::spawn_blocking(move || -> Option<(u32, u32)> {
        let p = Path::new(&path_clone);
        if let Some(d) = png_dimensions(p) {
            return Some(d);
        }
        if p.extension().is_some_and(|e| e.eq_ignore_ascii_case("svg")) {
            if let Some((w, h)) = svg_dimensions(p) {
                let (wu, hu) = (w.round() as u32, h.round() as u32);
                if wu > 0 && hu > 0 {
                    return Some((wu, hu));
                }
            }
        }
        None
    })
    .await
    {
        return Ok(dims);
    }

    let input = format!("{path}[0]");
    let args = ["-ping", "-format", "%w %h", input.as_str()];
    let result = tokio::time::timeout(Duration::from_secs(20), async {
        match Command::new("magick").arg("identify").args(args).kill_on_drop(true).output().await {
            Err(e) if e.kind() == std::io::ErrorKind::NotFound => {
                Command::new("identify").args(args).kill_on_drop(true).output().await
            }
            other => other,
        }
    })
    .await
    .map_err(|_| "La medida tardó demasiado".to_string())?
    .map_err(|e| e.to_string())?;
    if !result.status.success() {
        return Err("No se pudo medir la imagen".into());
    }
    let text = String::from_utf8_lossy(&result.stdout);
    text.split_once(' ')
        .and_then(|(w, h)| Some((w.parse().ok()?, h.trim().parse().ok()?)))
        .ok_or_else(|| format!("Medida ilegible: {text}"))
}

async fn create_preview(path: String, hero: bool, cache: PathBuf) -> Result<String, String> {
    let size = if hero { 1280 } else { 480 };
    let lookup_cache = cache.clone();
    let (source, output, exists, ext, svg_density) = tokio::task::spawn_blocking(move || -> Result<_, String> {
        let source = std::fs::canonicalize(&path).map_err(|e| e.to_string())?;
        let meta = std::fs::metadata(&source).map_err(|e| e.to_string())?;
        let name = cache_filename(&source, &meta, size)?;
        let output = lookup_cache.join(name);
        let exists = output.is_file();
        let ext = source
            .extension()
            .and_then(|e| e.to_str())
            .map(|e| e.to_ascii_lowercase())
            .unwrap_or_default();
        let svg_density = if !exists && ext == "svg" {
            svg_density_for(&source, size)
        } else {
            None
        };
        Ok((source, output, exists, ext, svg_density))
    })
    .await
    .map_err(|e| e.to_string())??;

    if exists {
        return Ok(output.to_string_lossy().into_owned());
    }

    let inflight = {
        let mut map = inflight_map().lock().map_err(|e| e.to_string())?;
        if let Some(rx) = map.get(&output) {
            Err(rx.clone())
        } else {
            let (tx, rx) = watch::channel(None);
            map.insert(output.clone(), rx);
            Ok(InflightGuard {
                key: output.clone(),
                tx: Some(tx),
            })
        }
    };

    match inflight {
        Ok(guard) => generate_and_cache(source, output, cache, size, ext, svg_density, guard).await,
        Err(mut rx) => {
            rx.wait_for(|v| v.is_some())
                .await
                .map_err(|_| "Previsualización cancelada".to_string())?;
            rx.borrow()
                .clone()
                .unwrap_or_else(|| Err("Previsualización cancelada".into()))
        }
    }
}

async fn generate_and_cache(
    source: PathBuf,
    output: PathBuf,
    cache: PathBuf,
    size: u32,
    ext: String,
    svg_density: Option<String>,
    guard: InflightGuard,
) -> Result<String, String> {
    let res = generate_and_cache_inner(source, &output, &cache, size, &ext, svg_density).await;
    guard.finish(res)
}

async fn generate_and_cache_inner(
    source: PathBuf,
    output: &Path,
    cache: &Path,
    size: u32,
    ext: &str,
    svg_density: Option<String>,
) -> Result<String, String> {
    let _permit = preview_semaphore().acquire().await.map_err(|e| e.to_string())?;
    if tokio::fs::try_exists(output).await.unwrap_or(false) {
        return Ok(output.to_string_lossy().into_owned());
    }
    tokio::fs::create_dir_all(cache).await.map_err(|e| e.to_string())?;

    let is_video = matches!(ext, "mp4" | "webm" | "mkv" | "mov" | "m4v");
    let mut jpeg_bytes: Option<Vec<u8>> = None;
    if is_video {
        let vf = format!("scale='min({size},iw)':'min({size},ih)':force_original_aspect_ratio=decrease");
        let source_str = source.to_string_lossy().into_owned();
        if let Ok(Ok(out)) = tokio::time::timeout(
            Duration::from_secs(20),
            Command::new("ffmpeg")
                .args([
                    "-v", "error", "-nostdin", "-threads", "1",
                    "-i", source_str.as_str(),
                    "-an", "-sn", "-dn", "-frames:v", "1",
                    "-vf", vf.as_str(),
                    "-q:v", "4", "-f", "image2pipe", "-vcodec", "mjpeg", "-",
                ])
                .kill_on_drop(true)
                .output(),
        )
        .await
        {
            if out.status.success() && out.stdout.starts_with(&[0xFF, 0xD8]) {
                jpeg_bytes = Some(out.stdout);
            }
        }
    }

    let bytes = match jpeg_bytes {
        Some(b) => b,
        None => {
            // Output goes through memory so concurrent requests never read a partial JPEG.
            // Bound CPU usage and execution time; only the first frame of animated inputs.
            let mut args: Vec<String> = vec![
                "-limit".into(), "thread".into(), "1".into(),
                "-limit".into(), "memory".into(), "128MiB".into(),
                "-limit".into(), "map".into(), "256MiB".into(),
            ];
            if matches!(ext, "jpg" | "jpeg") {
                args.extend(["-define".into(), format!("jpeg:size={size}x{size}")]);
            } else if let Some(density) = svg_density {
                args.extend(["-density".into(), density]);
            }
            args.extend([
                format!("{}[0]", source.to_string_lossy()),
                "-auto-orient".into(),
                "-scale".into(), format!("{size}x{size}>"),
                "-background".into(), "black".into(),
                "-alpha".into(), "remove".into(),
                "-strip".into(),
                "-quality".into(), "85".into(),
                "jpg:-".into(),
            ]);
            let result = tokio::time::timeout(Duration::from_secs(20), async {
                match Command::new("magick").args(&args).kill_on_drop(true).output().await {
                    Err(e) if e.kind() == std::io::ErrorKind::NotFound => {
                        Command::new("convert").args(&args).kill_on_drop(true).output().await
                    }
                    other => other,
                }
            })
            .await
            .map_err(|_| "La previsualización tardó demasiado".to_string())?
            .map_err(|e| e.to_string())?;
            if !result.status.success() {
                return Err("No se pudo crear la previsualización".into());
            }
            result.stdout
        }
    };

    // Distinct temporary names also cover two requests for the same source.
    static NEXT: std::sync::atomic::AtomicU64 = std::sync::atomic::AtomicU64::new(0);
    let temp = output.with_extension(format!(
        "{}.{}.tmp",
        std::process::id(),
        NEXT.fetch_add(1, std::sync::atomic::Ordering::Relaxed)
    ));
    let output_buf = output.to_path_buf();
    tokio::task::spawn_blocking(move || -> Result<(), String> {
        std::fs::write(&temp, bytes).map_err(|e| e.to_string())?;
        std::fs::rename(&temp, &output_buf).map_err(|e| e.to_string())
    })
    .await
    .map_err(|e| e.to_string())??;
    Ok(output.to_string_lossy().into_owned())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test]
    async fn bounded_dimensions_cache_reuse_and_source_changes() {
        let root = std::env::temp_dir().join(format!("bookos-preview-test-{}", std::process::id()));
        tokio::fs::create_dir_all(&root).await.unwrap();
        let source = root.join("source.ppm");
        let write_source = |width: usize| {
            let mut bytes = format!("P6\n{width} 1600\n255\n").into_bytes();
            bytes.resize(bytes.len() + width * 1600 * 3, 120);
            std::fs::write(&source, bytes).unwrap();
        };
        write_source(2560);
        let path = source.to_string_lossy().into_owned();
        let cache = root.join("cache");
        let small = create_preview(path.clone(), false, cache.clone()).await.unwrap();
        let modified = std::fs::metadata(&small).unwrap().modified().unwrap();
        assert_eq!(small, create_preview(path.clone(), false, cache.clone()).await.unwrap());
        assert_eq!(modified, std::fs::metadata(&small).unwrap().modified().unwrap());
        let hero = create_preview(path.clone(), true, cache.clone()).await.unwrap();
        for (preview, expected) in [(&small, "480 300"), (&hero, "1280 800")] {
            let info = Command::new("magick").args(["identify", "-format", "%w %h", preview]).output().await.unwrap();
            assert!(info.status.success());
            assert_eq!(String::from_utf8_lossy(&info.stdout), expected);
        }
        write_source(2561);
        assert_ne!(small, create_preview(path, false, cache.clone()).await.unwrap());
        assert!(create_preview(root.join("missing").to_string_lossy().into_owned(), false, cache).await.is_err());
        std::fs::remove_dir_all(root).unwrap();
    }

    #[tokio::test]
    async fn svg_density_lookup_dedup_and_fast_wallpaper_size() {
        let root = std::env::temp_dir().join(format!("bookos-preview-opt-test-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&root);
        tokio::fs::create_dir_all(&root).await.unwrap();
        let cache = root.join("cache");

        // 1. SVG parsing: ignore stroke-width, handle px, %, viewBox fallback, and generate exact 480x300 / 1280x800 previews
        let svg = root.join("wall.svg");
        std::fs::write(
            &svg,
            r##"<svg xmlns="http://www.w3.org/2000/svg" stroke-width="10" width="2880px" height="1800px" viewBox="0 0 1600 1000"><rect width="1600" height="1000" fill="#112233"/></svg>"##,
        )
        .unwrap();
        assert_eq!(svg_dimensions(&svg), Some((2880.0, 1800.0)));
        assert_eq!(svg_density_for(&svg, 480).as_deref(), Some("16.0000"));
        assert_eq!(svg_density_for(&svg, 1280).as_deref(), Some("42.6667"));
        assert_eq!(wallpaper_size(svg.to_string_lossy().into_owned()).await.unwrap(), (2880, 1800));

        let svg_vb = root.join("vb.svg");
        std::fs::write(&svg_vb, r##"<svg width="100%" viewBox="0 0 2880 1800"><rect width="2880" height="1800" fill="#000"/></svg>"##).unwrap();
        assert_eq!(svg_dimensions(&svg_vb), Some((2880.0, 1800.0)));

        let svg_small = root.join("small.svg");
        std::fs::write(&svg_small, r##"<svg width="32" height="32"><rect width="32" height="32" fill="#000"/></svg>"##).unwrap();
        assert_eq!(svg_density_for(&svg_small, 480), None);

        // 2. Cache lookup helper before and after generation (with and without pre-scanned set)
        let svg_str = svg.to_string_lossy().into_owned();
        assert_eq!(cached_preview_in(&svg_str, false, &cache, None), None);
        let (r1, r2) = tokio::join!(
            create_preview(svg_str.clone(), false, cache.clone()),
            create_preview(svg_str.clone(), false, cache.clone())
        );
        let small_out = r1.unwrap();
        assert_eq!(small_out, r2.unwrap());
        let hero_out = create_preview(svg_str.clone(), true, cache.clone()).await.unwrap();

        for (preview, expected) in [(&small_out, "480 300"), (&hero_out, "1280 800")] {
            let info = Command::new("magick").args(["identify", "-format", "%w %h", preview]).output().await.unwrap();
            assert!(info.status.success());
            assert_eq!(String::from_utf8_lossy(&info.stdout), expected);
        }

        let entries = existing_cache_entries(&cache);
        assert_eq!(cached_preview_in(&svg_str, false, &cache, Some(&entries)), Some(small_out.clone()));
        assert_eq!(cached_preview_in(&svg_str, true, &cache, None), Some(hero_out));

        // 3. Fast PNG header sizing
        let png = root.join("sample.png");
        let status = Command::new("magick").args(["-size", "640x360", "xc:#123456", png.to_str().unwrap()]).status().await.unwrap();
        assert!(status.success());
        assert_eq!(wallpaper_size(png.to_string_lossy().into_owned()).await.unwrap(), (640, 360));

        std::fs::remove_dir_all(root).unwrap();
    }
}
