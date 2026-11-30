const fs = require('fs');
const path = require('path');

const directory = './src';

function walkDir(dir, callback) {
  fs.readdirSync(dir).forEach(f => {
    const dirPath = path.join(dir, f);
    const isDirectory = fs.statSync(dirPath).isDirectory();
    isDirectory ? walkDir(dirPath, callback) : callback(path.join(dir, f));
  });
}

const replacements = [
  // Backgrounds
  { regex: /bg-\[#050507\]/g, replace: 'bg-base-bg' },
  { regex: /bg-\[#08080a\]/g, replace: 'bg-base-bg' },
  { regex: /bg-transparent/g, replace: 'bg-base-sidebar' }, // Often used for sidebar/header in previous iteration
  { regex: /bg-black\/40/g, replace: 'bg-base-card' },
  { regex: /bg-black\/60/g, replace: 'bg-base-elevated' },
  { regex: /bg-black\/20/g, replace: 'bg-base-card' },
  { regex: /bg-white\/5/g, replace: 'bg-base-card' },
  { regex: /bg-white\/10/g, replace: 'bg-base-elevated' },
  { regex: /bg-white\/20/g, replace: 'bg-base-elevated' },
  { regex: /hover:bg-white\/5/g, replace: 'hover:bg-base-elevated' },
  { regex: /hover:bg-white\/10/g, replace: 'hover:bg-base-elevated' },
  { regex: /hover:bg-white\/20/g, replace: 'hover:bg-base-elevated' },
  { regex: /hover:bg-black\/60/g, replace: 'hover:bg-base-elevated' },

  // Borders
  { regex: /border-white\/5/g, replace: 'border-base-border' },
  { regex: /border-white\/10/g, replace: 'border-base-border' },
  { regex: /border-white\/20/g, replace: 'border-base-border' },
  { regex: /border-red-900\/50/g, replace: 'border-base-critical/50' },
  { regex: /border-amber-900\/50/g, replace: 'border-base-warning/50' },
  { regex: /border-blue-900\/50/g, replace: 'border-base-accent/50' },
  { regex: /border-green-900\/50/g, replace: 'border-base-success/50' },
  { regex: /border-red-600/g, replace: 'border-base-critical' },
  { regex: /border-amber-500/g, replace: 'border-base-warning' },
  { regex: /border-blue-500/g, replace: 'border-base-accent' },
  { regex: /border-green-500/g, replace: 'border-base-success' },
  { regex: /border-green-500\/20/g, replace: 'border-base-success/20' },
  { regex: /border-red-600\/50/g, replace: 'border-base-critical/50' },
  
  // Text Colors
  { regex: /text-white\/30/g, replace: 'text-base-muted' },
  { regex: /text-white\/40/g, replace: 'text-base-muted' },
  { regex: /text-white\/50/g, replace: 'text-base-muted' },
  { regex: /text-white\/60/g, replace: 'text-base-muted' },
  { regex: /text-white\/70/g, replace: 'text-base-text' },
  { regex: /text-white/g, replace: 'text-base-text' },
  { regex: /text-red-400/g, replace: 'text-base-critical' },
  { regex: /text-red-500/g, replace: 'text-base-critical' },
  { regex: /text-red-600/g, replace: 'text-base-critical' },
  { regex: /text-amber-400/g, replace: 'text-base-warning' },
  { regex: /text-amber-500/g, replace: 'text-base-warning' },
  { regex: /text-blue-400/g, replace: 'text-base-accent' },
  { regex: /text-blue-500/g, replace: 'text-base-accent' },
  { regex: /text-green-400/g, replace: 'text-base-success' },
  { regex: /text-green-500/g, replace: 'text-base-success' },
  
  // Status Backgrounds
  { regex: /bg-red-500\/10/g, replace: 'bg-base-critical/10' },
  { regex: /bg-red-500\/20/g, replace: 'bg-base-critical/20' },
  { regex: /bg-red-600\/20/g, replace: 'bg-base-critical/20' },
  { regex: /bg-amber-500\/10/g, replace: 'bg-base-warning/10' },
  { regex: /bg-amber-500\/20/g, replace: 'bg-base-warning/20' },
  { regex: /bg-blue-500\/10/g, replace: 'bg-base-accent/10' },
  { regex: /bg-blue-500\/20/g, replace: 'bg-base-accent/20' },
  { regex: /bg-green-500\/10/g, replace: 'bg-base-success/10' },
  { regex: /bg-green-500\/20/g, replace: 'bg-base-success/20' },
  { regex: /bg-red-600/g, replace: 'bg-base-critical' },
  { regex: /hover:bg-red-700/g, replace: 'hover:bg-base-critical/80' },

  // Typography - Removing tiny text, tracking, uppercase
  { regex: /text-\[9px\] uppercase tracking-widest/g, replace: 'text-xs text-base-muted' },
  { regex: /text-\[10px\] uppercase tracking-widest/g, replace: 'text-sm font-semibold' },
  { regex: /text-\[10px\] uppercase tracking-wider/g, replace: 'text-sm' },
  { regex: /text-\[10px\]/g, replace: 'text-sm' },
  { regex: /text-\[11px\]/g, replace: 'text-sm' },
  { regex: /text-xs uppercase tracking-widest/g, replace: 'text-lg font-semibold' },
  { regex: /text-xs uppercase tracking-wider/g, replace: 'text-base' },
  { regex: /text-sm uppercase tracking-wider/g, replace: 'text-lg' },
  { regex: /text-sm font-light tracking-widest/g, replace: 'text-xl font-semibold' },
  { regex: /text-2xl font-light serif/g, replace: 'text-3xl font-bold' },
  { regex: /font-light serif/g, replace: 'font-semibold' },
  { regex: /italic serif/g, replace: 'font-semibold' },
  { regex: /uppercase tracking-widest/g, replace: '' },
  { regex: /uppercase tracking-wider/g, replace: '' },
  { regex: /uppercase/g, replace: '' },
  { regex: /font-mono/g, replace: '' }, // Often used for small text, reverting for readability
  { regex: /tracking-\[0\.2em\]/g, replace: '' },
];

walkDir(directory, function(filePath) {
  if (filePath.endsWith('.tsx') || filePath.endsWith('.ts')) {
    let content = fs.readFileSync(filePath, 'utf8');
    let original = content;
    
    replacements.forEach(({ regex, replace }) => {
      content = content.replace(regex, replace);
    });

    // Cleanup extra spaces left by removed classes
    content = content.replace(/\s+/g, ' ');
    content = content.replace(/className="\s+/g, 'className="');
    content = content.replace(/\s+"/g, '"');
    
    // Some tags might have broken formatting due to space collapsing, let's just do a simpler space cleanup
    content = original;
    replacements.forEach(({ regex, replace }) => {
      content = content.replace(regex, replace);
    });
    
    // Fix multiple spaces in className strings
    content = content.replace(/className="([^"]+)"/g, (match, p1) => {
      return `className="${p1.replace(/\s+/g, ' ').trim()}"`;
    });
    
    // Fix multiple spaces in template literals
    content = content.replace(/className=\{`([^`]+)`\}/g, (match, p1) => {
      return `className={\`${p1.replace(/\s+/g, ' ').trim()}\`}`;
    });

    if (content !== original) {
      fs.writeFileSync(filePath, content, 'utf8');
      console.log('Updated', filePath);
    }
  }
});
