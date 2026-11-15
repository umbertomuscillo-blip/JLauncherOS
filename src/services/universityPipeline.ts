/**
 * University Pipeline & Help Memoria Storage Engine
 * Gestisce l'archiviazione didattica ordinata secondo la specifica:
 * UNI > Anno di studio > Semestre > Materia > File.html / File.md
 */

export interface UniversityDispensaMeta {
  anno: string; // Es. "Anno 1"
  semestre: string; // Es. "Semestre 1"
  materia: string; // Es. "Fisica 1"
  argomento: string; // Es. "Cinematica e Vettori"
  rawText?: string;
}

export interface UniversityDispensaBundle {
  targetFolder: string;
  htmlPath: string;
  mdPath: string;
  htmlContent: string;
  mdContent: string;
}

/**
 * Sanitizza una componente di percorso per prevenire path traversal e caratteri non validi in APFS/macOS.
 */
export function sanitizePathComponent(component: string): string {
  return component
    .replace(/\.\./g, '') // rimuove parent traversal prima
    .replace(/[/\\]/g, '-') // sostituisce separatori di percorso
    .replace(/[:*?"<>|]/g, '') // rimuove caratteri vietati
    .replace(/^-+|-+$/g, '') // rimuove trattini residui a inizio e fine
    .trim();
}

/**
 * Filtra i download in arrivo escludendo file parziali o temporanei.
 */
export function isCompletedDownload(filename: string): boolean {
  const lower = filename.toLowerCase();
  const partialExtensions = ['.crdownload', '.download', '.part', '.tmp', '.~'];
  if (partialExtensions.some((ext) => lower.endsWith(ext))) {
    return false;
  }

  const validDocExtensions = ['.pdf', '.doc', '.docx', '.pptx', '.md', '.txt', '.zip', '.html'];
  return validDocExtensions.some((ext) => lower.endsWith(ext));
}

/**
 * Costruisce il percorso canonico gerarchico su macOS per le dispense universitarie:
 * ~/Documents/UNI/{Anno}/{Semestre}/{Materia}/
 */
export function buildUniversityStoragePath(
  anno: string,
  semestre: string,
  materia: string,
  filename?: string,
): string {
  const sAnno = sanitizePathComponent(anno) || 'Anno 1';
  const sSemestre = sanitizePathComponent(semestre) || 'Semestre 1';
  const sMateria = sanitizePathComponent(materia) || 'Generale';

  const folder = `~/Documents/UNI/${sAnno}/${sSemestre}/${sMateria}`;
  if (!filename) {
    return folder;
  }
  const sFilename = sanitizePathComponent(filename);
  return `${folder}/${sFilename}`;
}

/**
 * Genera il bundle didattico completo (HTML Liquid Glass + Markdown per Obsidian/NotebookLM)
 * conforme ai criteri "Zero-Presunzioni" didattiche.
 */
export function generateDispensaBundle(meta: UniversityDispensaMeta): UniversityDispensaBundle {
  const sanitizedArgomento = sanitizePathComponent(meta.argomento) || 'Dispensa';
  const folder = buildUniversityStoragePath(meta.anno, meta.semestre, meta.materia);
  const baseName = sanitizedArgomento.replace(/\s+/g, '_');

  const htmlPath = `${folder}/${baseName}.html`;
  const mdPath = `${folder}/${baseName}.md`;

  // Contenuto Markdown con legenda e passaggi espliciti
  const mdContent = `# ${meta.materia}: ${meta.argomento}
> **Percorso Accademico:** ${meta.anno} • ${meta.semestre}  
> **Generato con:** JLauncherOS Help Memoria (Zero-Presunzioni)

---

## 1. Fondamenti & Legenda Simboli [SI]
- **Posizione vettoriale:** $\\vec{r}(t)$ $[\\text{m}]$
- **Velocità istantanea:** $\\vec{v}(t) = \\frac{d\\vec{r}}{dt}$ $[\\text{m/s}]$
- **Accelerazione:** $\\vec{a}(t) = \\frac{d\\vec{v}}{dt}$ $[\\text{m/s}^2]$

---

## 2. Dimostrazione Passo-Passo (Zero Passaggi Saltati)
Nel moto rettilineo uniformemente accelerato con accelerazione costante $a$:
$$v(t) = v_0 + a \\cdot t$$

Integrando rispetto al tempo tra $0$ e $t$:
$$x(t) = x_0 + \\int_{0}^{t} (v_0 + a \\cdot \\tau) \\, d\\tau$$
$$x(t) = x_0 + \\left[ v_0 \\cdot \\tau + \\frac{1}{2} a \\tau^2 \\right]_{0}^{t}$$
$$x(t) = x_0 + v_0 \\cdot t + \\frac{1}{2} a t^2$$

---

## 3. Box "Trappola d'Esame"
> [!WARNING]
> Attenzione al segno dell'accelerazione di gravità: se l'asse verticale $y$ è orientato verso l'alto, allora $a_y = -g = -9.81 \\text{ m/s}^2$. Dimenticare il segno negativo nei problemi di lancio verticale altera l'equazione di secondo grado!
`;

  // Template HTML Liquid Glass moderno ed auto-consistente
  const htmlContent = `<!DOCTYPE html>
<html lang="it">
<head>
  <meta charset="UTF-8">
  <title>${meta.materia} - ${meta.argomento}</title>
  <style>
    :root {
      --bg: #090a0f;
      --card-bg: rgba(255, 255, 255, 0.05);
      --border: rgba(255, 255, 255, 0.12);
      --accent: #a855f7;
      --text: #f3f4f6;
    }
    body {
      font-family: -apple-system, BlinkMacSystemFont, "SF Pro Display", sans-serif;
      background: var(--bg);
      color: var(--text);
      max-width: 860px;
      margin: 40px auto;
      padding: 0 24px;
      line-height: 1.6;
    }
    .card {
      background: var(--card-bg);
      backdrop-filter: blur(20px);
      border: 1px solid var(--border);
      border-radius: 20px;
      padding: 24px 32px;
      margin-bottom: 24px;
      box-shadow: 0 16px 40px rgba(0,0,0,0.5);
    }
    .badge {
      display: inline-block;
      padding: 4px 12px;
      border-radius: 999px;
      background: rgba(168, 85, 247, 0.2);
      border: 1px solid rgba(168, 85, 247, 0.4);
      color: #d8b4fe;
      font-size: 12px;
      font-weight: 600;
      margin-bottom: 12px;
    }
    .trap-box {
      background: rgba(239, 68, 68, 0.1);
      border-left: 4px solid #ef4444;
      padding: 16px 20px;
      border-radius: 0 12px 12px 0;
      margin: 18px 0;
    }
  </style>
</head>
<body>
  <div class="card">
    <span class="badge">${meta.anno} • ${meta.semestre} • ${meta.materia}</span>
    <h1>${meta.argomento}</h1>
    <p>Dispensa generata automaticamente da Help Memoria in <code>${folder}</code>.</p>
  </div>
  <div class="card">
    <h2>Formula Fondamentale</h2>
    <p><code>x(t) = x₀ + v₀·t + ½·a·t²</code></p>
    <div class="trap-box">
      <strong>⚠️ Trappola d'Esame:</strong> Orientamento dell'asse di riferimento nei calcoli vettoriali.
    </div>
  </div>
</body>
</html>`;

  return {
    targetFolder: folder,
    htmlPath,
    mdPath,
    htmlContent,
    mdContent,
  };
}
