/**
 * Code Scaffold Executor
 * Generates complete app scaffolds as ZIP files
 * Works WITHOUT GitHub or any integrations
 */

import { createClient } from '@/lib/supabase/server'
import * as fs from 'fs/promises'
import * as path from 'path'
import { createWriteStream } from 'fs'
import { pipeline } from 'stream/promises'

export interface ScaffoldConfig {
  projectType: 'web_app' | 'api' | 'fullstack' | 'mobile' | 'saas'
  techStack?: string[]
  features?: string[]
  name: string
  description?: string
}

export class CodeScaffoldExecutor {
  /**
   * Generate a complete app scaffold
   */
  static async generateScaffold(
    projectId: string,
    userId: string,
    config: ScaffoldConfig
  ): Promise<{ artifactPath: string; artifactUrl: string }> {
    const supabase = await createClient()
    
    // Create project directory
    const projectDir = path.join(process.cwd(), 'public', 'generated', projectId)
    await fs.mkdir(projectDir, { recursive: true })

    // Generate scaffold based on project type
    let scaffold: Record<string, string> = {}

    switch (config.projectType) {
      case 'web_app':
        scaffold = await this.generateWebAppScaffold(config)
        break
      case 'api':
        scaffold = await this.generateApiScaffold(config)
        break
      case 'fullstack':
        scaffold = await this.generateFullstackScaffold(config)
        break
      case 'saas':
        scaffold = await this.generateSaaSScaffold(config)
        break
      default:
        scaffold = await this.generateGenericScaffold(config)
    }

    // Write all files
    for (const [filePath, content] of Object.entries(scaffold)) {
      const fullPath = path.join(projectDir, filePath)
      const dir = path.dirname(fullPath)
      await fs.mkdir(dir, { recursive: true })
      await fs.writeFile(fullPath, content, 'utf-8')
    }

    // Create ZIP file
    const zipPath = path.join(projectDir, `${config.name}-scaffold.zip`)
    await this.createZip(projectDir, zipPath, Object.keys(scaffold))

    // Generate public URL
    const artifactUrl = `/generated/${projectId}/${config.name}-scaffold.zip`
    const artifactPath = zipPath

    return { artifactPath, artifactUrl }
  }

  private static async generateWebAppScaffold(config: ScaffoldConfig): Promise<Record<string, string>> {
    const name = config.name.toLowerCase().replace(/\s+/g, '-')
    
    return {
      'package.json': JSON.stringify({
        name,
        version: '1.0.0',
        description: config.description || 'Web application',
        scripts: {
          dev: 'next dev',
          build: 'next build',
          start: 'next start',
        },
        dependencies: {
          'next': '^14.0.0',
          'react': '^18.2.0',
          'react-dom': '^18.2.0',
        },
      }, null, 2),
      'README.md': `# ${config.name}

${config.description || 'Web application built with Next.js'}

## Getting Started

\`\`\`bash
npm install
npm run dev
\`\`\`

Open [http://localhost:3000](http://localhost:3000) to see the app.
`,
      'next.config.js': `/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
}

module.exports = nextConfig
`,
      'tsconfig.json': JSON.stringify({
        compilerOptions: {
          target: 'es5',
          lib: ['dom', 'dom.iterable', 'esnext'],
          allowJs: true,
          skipLibCheck: true,
          strict: true,
          forceConsistentCasingInFileNames: true,
          noEmit: true,
          esModuleInterop: true,
          module: 'esnext',
          moduleResolution: 'bundler',
          resolveJsonModule: true,
          isolatedModules: true,
          jsx: 'preserve',
          incremental: true,
          plugins: [{ name: 'next' }],
          paths: {
            '@/*': ['./*'],
          },
        },
        include: ['next-env.d.ts', '**/*.ts', '**/*.tsx', '.next/types/**/*.ts'],
        exclude: ['node_modules'],
      }, null, 2),
      'app/layout.tsx': `import type { Metadata } from 'next'

export const metadata: Metadata = {
  title: '${config.name}',
  description: '${config.description || ''}',
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  )
}
`,
      'app/page.tsx': `export default function Home() {
  return (
    <main className="min-h-screen p-8">
      <h1 className="text-4xl font-bold mb-4">${config.name}</h1>
      <p className="text-lg text-gray-600">
        ${config.description || 'Welcome to your new application'}
      </p>
    </main>
  )
}
`,
      'app/globals.css': `@tailwind base;
@tailwind components;
@tailwind utilities;
`,
      'tailwind.config.ts': `import type { Config } from 'tailwindcss'

const config: Config = {
  content: [
    './app/**/*.{js,ts,jsx,tsx,mdx}',
    './components/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {},
  },
  plugins: [],
}
export default config
`,
      '.gitignore': `# Dependencies
node_modules/
/.pnp
.pnp.js

# Testing
/coverage

# Next.js
/.next/
/out/

# Production
/build

# Misc
.DS_Store
*.pem

# Debug
npm-debug.log*
yarn-debug.log*
yarn-error.log*

# Local env files
.env*.local
`,
      '.env.example': `# Environment variables
NEXT_PUBLIC_APP_URL=http://localhost:3000
`,
    }
  }

  private static async generateApiScaffold(config: ScaffoldConfig): Promise<Record<string, string>> {
    const name = config.name.toLowerCase().replace(/\s+/g, '-')
    
    return {
      'package.json': JSON.stringify({
        name,
        version: '1.0.0',
        description: config.description || 'API server',
        scripts: {
          dev: 'tsx watch src/index.ts',
          build: 'tsc',
          start: 'node dist/index.js',
        },
        dependencies: {
          'express': '^4.18.2',
          'cors': '^2.8.5',
        },
        devDependencies: {
          '@types/express': '^4.17.21',
          '@types/node': '^20.10.0',
          'tsx': '^4.7.0',
          'typescript': '^5.3.3',
        },
      }, null, 2),
      'README.md': `# ${config.name} API

${config.description || 'REST API server'}

## Getting Started

\`\`\`bash
npm install
npm run dev
\`\`\`

API will run on http://localhost:3000
`,
      'tsconfig.json': JSON.stringify({
        compilerOptions: {
          target: 'ES2020',
          module: 'commonjs',
          lib: ['ES2020'],
          outDir: './dist',
          rootDir: './src',
          strict: true,
          esModuleInterop: true,
          skipLibCheck: true,
          forceConsistentCasingInFileNames: true,
        },
        include: ['src/**/*'],
        exclude: ['node_modules'],
      }, null, 2),
      'src/index.ts': `import express from 'express'
import cors from 'cors'

const app = express()
const PORT = process.env.PORT || 3000

app.use(cors())
app.use(express.json())

app.get('/health', (req, res) => {
  res.json({ status: 'ok' })
})

app.get('/api', (req, res) => {
  res.json({ message: 'API is running' })
})

app.listen(PORT, () => {
  console.log(\`Server running on http://localhost:\${PORT}\`)
})
`,
      '.gitignore': `node_modules/
dist/
.env
*.log
`,
    }
  }

  private static async generateFullstackScaffold(config: ScaffoldConfig): Promise<Record<string, string>> {
    // Combine web app + API
    const webApp = await this.generateWebAppScaffold(config)
    const api = await this.generateApiScaffold({ ...config, name: `${config.name} API` })
    
    return {
      ...webApp,
      'api/package.json': api['package.json'],
      'api/src/index.ts': api['src/index.ts'],
      'api/tsconfig.json': api['tsconfig.json'],
    }
  }

  private static async generateSaaSScaffold(config: ScaffoldConfig): Promise<Record<string, string>> {
    const webApp = await this.generateWebAppScaffold(config)
    
    return {
      ...webApp,
      'app/auth/login/page.tsx': `export default function LoginPage() {
  return (
    <main className="min-h-screen flex items-center justify-center">
      <div className="max-w-md w-full p-8 border rounded-lg">
        <h1 className="text-2xl font-bold mb-4">Sign In</h1>
        <p className="text-gray-600 mb-6">Welcome to ${config.name}</p>
        {/* Add your auth form here */}
      </div>
    </main>
  )
}
`,
      'app/dashboard/page.tsx': `export default function Dashboard() {
  return (
    <main className="min-h-screen p-8">
      <h1 className="text-3xl font-bold mb-4">Dashboard</h1>
      <p>Your ${config.name} dashboard</p>
    </main>
  )
}
`,
    }
  }

  private static async generateGenericScaffold(config: ScaffoldConfig): Promise<Record<string, string>> {
    return {
      'README.md': `# ${config.name}

${config.description || 'Project scaffold'}

## Getting Started

This is a basic project scaffold. Customize it to fit your needs.
`,
      'package.json': JSON.stringify({
        name: config.name.toLowerCase().replace(/\s+/g, '-'),
        version: '1.0.0',
        description: config.description || '',
      }, null, 2),
    }
  }

  private static async createZip(
    sourceDir: string,
    zipPath: string,
    files: string[]
  ): Promise<void> {
    // Dynamic import for archiver (Node.js only)
    const archiver = (await import('archiver')).default
    
    return new Promise((resolve, reject) => {
      const output = createWriteStream(zipPath)
      const archive = archiver('zip', { zlib: { level: 9 } })

      output.on('close', () => resolve())
      archive.on('error', (err) => reject(err))

      archive.pipe(output)

      for (const file of files) {
        const fullPath = path.join(sourceDir, file)
        archive.file(fullPath, { name: file })
      }

      archive.finalize()
    })
  }
}
