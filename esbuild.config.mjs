import esbuild from "esbuild";
import process from "process";
import builtins from "builtin-modules";

// Si el segundo argumento al correr el script es "production", compilamos una vez.
// Si no, entramos en modo watch: recompila cada vez que guardas un archivo.
const prod = process.argv[2] === "production";

const context = await esbuild.context({
  entryPoints: ["src/main.ts"],   // punto de entrada de nuestro código
  bundle: true,                   // incluye todas las importaciones en un solo archivo
  external: [                     // estas librerías NO se incluyen en el bundle:
    "obsidian",                   // Obsidian las provee en tiempo de ejecución
    "electron",
    "@codemirror/autocomplete",
    "@codemirror/collab",
    "@codemirror/commands",
    "@codemirror/language",
    "@codemirror/lint",
    "@codemirror/search",
    "@codemirror/state",
    "@codemirror/view",
    "@lezer/common",
    "@lezer/highlight",
    "@lezer/lr",
    ...builtins,                  // módulos nativos de Node (fs, path, etc.)
  ],
  format: "cjs",                  // CommonJS: el formato que Obsidian espera
  target: "es2018",
  logLevel: "info",
  sourcemap: prod ? false : "inline",
  treeShaking: true,
  outfile: "main.js",             // el archivo que Obsidian va a cargar
});

if (prod) {
  await context.rebuild();
  process.exit(0);
} else {
  await context.watch();          // modo dev: queda escuchando cambios
}