import fs from 'fs';

let app = fs.readFileSync('src/App.tsx', 'utf8');

// Add import
app = app.replace("import Dashboard from './pages/Dashboard';", "import Dashboard from './pages/Dashboard';\nimport Emergency from './pages/Emergency';");

// Add route
app = app.replace("<Route path=\"dashboard\" element={<Dashboard />} />", "<Route path=\"dashboard\" element={<Dashboard />} />\n              <Route path=\"emergency\" element={<Emergency />} />");

fs.writeFileSync('src/App.tsx', app, 'utf8');

let layout = fs.readFileSync('src/layouts/MainLayout.tsx', 'utf8');

// Add to navItems
const navItemsReplacement = `const navItems = [
  { icon: LayoutDashboard, label: 'Dashboard', to: '/dashboard' },
  { icon: Siren, label: 'Emergency Alerts', to: '/emergency' },`;

layout = layout.replace("const navItems = [\n  { icon: LayoutDashboard, label: 'Dashboard', to: '/dashboard' },", navItemsReplacement);

// Import Siren
layout = layout.replace("import { Network, LayoutDashboard", "import { Siren, Network, LayoutDashboard");

fs.writeFileSync('src/layouts/MainLayout.tsx', layout, 'utf8');
