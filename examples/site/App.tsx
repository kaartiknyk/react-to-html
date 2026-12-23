const pages = [
  { path: '', name: 'Home', description: 'Welcome home' },
  { path: 'about', name: 'About', description: 'About this site' },
  { path: 'contact', name: 'Contact', description: 'Get in touch' },
]

export default function App() {
  const [part = ''] = (typeof window !== 'undefined' ? window.location.hash : '#/').replace(/^#\/?/, '').split('/')
  const page = Math.max(0, pages.findIndex((p) => p.path === part))
  const current = pages[page] ?? pages[0]

  return (
    <main className="min-h-screen bg-slate-50 p-8 text-slate-900">
      <nav className="mb-8 flex gap-4">
        {pages.map((p) => (
          <a key={p.path || 'home'} href={p.path ? `#/${p.path}` : '#/'} className="font-bold underline">
            {p.name}
          </a>
        ))}
      </nav>
      <h1 className="text-3xl font-bold">{current.name}</h1>
      <p className="mt-2 text-slate-600">{current.description}</p>
      <p className="mt-4 text-sm">Rendered page index: {page}</p>
    </main>
  )
}
