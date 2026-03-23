import {
  App,
  ItemView,
  Plugin,
  TFile,
  WorkspaceLeaf,
} from "obsidian";

// ─── CONCEPTOS DE LA API QUE USAMOS ──────────────────────────────────────────
//
// Plugin       → clase base que hereda todo plugin de Obsidian.
//                Tiene acceso a `this.app`, que es la puerta de entrada a todo.
//
// App          → objeto global de Obsidian. Contiene:
//                  · app.vault         → el sistema de archivos del vault
//                  · app.metadataCache → índice de links, tags, frontmatter
//                  · app.workspace     → la interfaz visual (paneles, pestañas)
//
// ItemView     → clase base para vistas personalizadas (paneles laterales,
//                pestañas, etc.). Nosotros la extendemos para crear el panel.
//
// WorkspaceLeaf → una "hoja" del workspace: el contenedor visual donde vive
//                 una vista. Piénsalo como una pestaña del navegador.
//
// TFile        → representa un archivo del vault (sus metadatos: path, nombre,
//                extensión, fecha). No contiene el texto; solo la referencia.
//
// ─────────────────────────────────────────────────────────────────────────────

const VIEW_TYPE_ORPHANS = "vault-health-orphans";
// Este string es el ID interno de nuestra vista. Obsidian lo usa para
// saber qué clase instanciar cuando necesita abrir o restaurar el panel.
// Debe ser único entre todos los plugins instalados.


// ══════════════════════════════════════════════════════════════════════════════
// VISTA LATERAL
// ══════════════════════════════════════════════════════════════════════════════

class OrphansView extends ItemView {

  constructor(leaf: WorkspaceLeaf) {
    super(leaf);
  }

  // Obsidian llama a estos tres métodos para identificar y mostrar la vista:

  getViewType(): string {
    return VIEW_TYPE_ORPHANS;
  }

  getDisplayText(): string {
    return "Notas huérfanas";
  }

  getIcon(): string {
    // Obsidian usa el set de íconos Lucide. "unlink" es una cadena rota.
    // Catálogo completo: https://lucide.dev/icons/
    return "unlink";
  }

  // onOpen() se llama una sola vez cuando el panel se monta en el workspace.
  async onOpen() {
    this.refresh();
  }

  // onClose() se llama cuando el panel se cierra o el plugin se desactiva.
  async onClose() {
    this.containerEl.empty();
  }

  // refresh() calcula las huérfanas y construye el HTML del panel.
  // Lo separamos de onOpen() para poder llamarlo más adelante si queremos
  // un botón de "Actualizar" (v0.2 quizás).
  refresh() {
    // containerEl es el div raíz de la vista.
    // children[0] = barra de título que Obsidian maneja sola.
    // children[1] = el área de contenido que nos pertenece.
    const container = this.containerEl.children[1];
    container.empty(); // limpiamos antes de repintar

    const orphans = this.getOrphanNotes();

    if (orphans.length === 0) {
      container.createEl("p", {
        text: "No hay notas huérfanas. ¡Vault saludable!",
      });
      return;
    }

    container.createEl("h4", {
      text: `${orphans.length} nota(s) sin links entrantes`,
    });

    const list = container.createEl("ul");

    for (const file of orphans) {
      const item = list.createEl("li");

      // Creamos un enlace clicable. Al hacer clic abre la nota en el editor.
      const link = item.createEl("a", {
        text: file.basename, // nombre del archivo sin extensión
        href: "#",
      });

      link.addEventListener("click", (e) => {
        e.preventDefault();
        // openLinkText(linkText, sourcePath, newLeaf)
        // Abre la nota como si hubieras hecho clic en un [[link]] interno.
        this.app.workspace.openLinkText(file.path, "", false);
      });
    }
  }

  // ─── LÓGICA CENTRAL: detectar notas huérfanas ──────────────────────────────
  //
  // metadataCache.resolvedLinks tiene esta forma:
  //
  //   {
  //     "notas/proyecto.md": {
  //       "notas/tarea-1.md": 2,   ← proyecto.md menciona tarea-1.md dos veces
  //       "notas/tarea-2.md": 1,
  //     },
  //     "notas/diario.md": {
  //       "notas/tarea-1.md": 1,
  //     }
  //   }
  //
  // Es decir: { origen: { destino: cantidad_de_menciones } }
  //
  // Para saber qué notas tienen links ENTRANTES, recorremos todos los destinos
  // y los metemos en un Set. Lo que no aparezca como destino = huérfana.
  //
  // ─────────────────────────────────────────────────────────────────────────────

  getOrphanNotes(): TFile[] {
    const { vault, metadataCache } = this.app;

    // vault.getMarkdownFiles() devuelve un TFile[] con todos los .md del vault.
    const allFiles = vault.getMarkdownFiles();

    // Construimos el Set de archivos que tienen al menos un link entrante.
    const filesWithIncomingLinks = new Set<string>();

    for (const destinosDelOrigen of Object.values(metadataCache.resolvedLinks)) {
      for (const destPath of Object.keys(destinosDelOrigen)) {
        filesWithIncomingLinks.add(destPath);
      }
    }

    // Huérfana = existe en el vault pero nadie la menciona.
    return allFiles.filter((file) => !filesWithIncomingLinks.has(file.path));
  }
}


// ══════════════════════════════════════════════════════════════════════════════
// PLUGIN PRINCIPAL
// ══════════════════════════════════════════════════════════════════════════════

export default class VaultHealthPlugin extends Plugin {

  async onload() {
    // Registramos la vista para que Obsidian sepa cómo construirla cuando la necesite.
    // Si no haces esto, llamar a setViewState({ type: VIEW_TYPE_ORPHANS }) fallará.
    this.registerView(
      VIEW_TYPE_ORPHANS,
      (leaf) => new OrphansView(leaf)
    );

    // Ícono en la ribbon (barra izquierda con íconos de plugins).
    this.addRibbonIcon("unlink", "Vault Health: Notas huérfanas", () => {
      this.activateView();
    });

    // Comando en la paleta (Ctrl+P / Cmd+P).
    this.addCommand({
      id: "show-orphan-notes",
      name: "Mostrar notas huérfanas",
      callback: () => this.activateView(),
    });
  }

  async onunload() {
    // Cuando el plugin se desactiva, cerramos todas las instancias abiertas de nuestra vista.
    // Si no haces esto, pueden quedar paneles "zombies" que Obsidian no sabe cómo restaurar.
    this.app.workspace.detachLeavesOfType(VIEW_TYPE_ORPHANS);
  }

  async activateView() {
    const { workspace } = this.app;

    // Evitamos duplicar el panel: si ya está abierto, solo lo enfocamos.
    const existing = workspace.getLeavesOfType(VIEW_TYPE_ORPHANS);
    if (existing.length > 0) {
      workspace.revealLeaf(existing[0]);
      return;
    }

    // getRightLeaf(false) obtiene el panel derecho existente sin crear uno nuevo.
    // Si no hay panel derecho, devuelve null, por eso el guard.
    const leaf = workspace.getRightLeaf(false);
    if (leaf) {
      await leaf.setViewState({
        type: VIEW_TYPE_ORPHANS,
        active: true,
      });
      workspace.revealLeaf(leaf);
    }
  }
}