export default {
  entry: './App.tsx',
  css: './styles.css',
  inlineCss: true,
  outDir: './out',
  routes: [
    {
      file: 'index.html',
      title: 'Home — Example Static Site',
      description: 'Home page rendered from React to static HTML.',
      props: {
        heading: 'Home Page',
        subtitle: 'Generated using react-to-html multi-page config.',
      },
    },
    {
      file: 'about.html',
      title: 'About — Example Static Site',
      description: 'About page rendered from React to static HTML.',
      props: {
        heading: 'About Page',
        subtitle: 'Each route can pass custom props, title, and metadata.',
      },
    },
  ],
}
