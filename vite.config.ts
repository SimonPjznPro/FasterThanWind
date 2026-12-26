import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

// Un seul fichier HTML en sortie : facile à héberger et à ouvrir sur téléphone.
export default defineConfig({ base: './', plugins: [viteSingleFile()] });
