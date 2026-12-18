import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  build: {
    rolldownOptions: {
      output: {
        codeSplitting: {
          includeDependenciesRecursively: false,
          groups: [
            { name: 'three-renderer', test: /[\\/]three[\\/]build[\\/]three\.module\.js/ },
            { name: 'three-core', test: /[\\/]three[\\/]build[\\/]three\.core\.js/ },
          ],
        },
      },
    },
  },
})
