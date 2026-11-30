import fs from 'fs';

let content = fs.readFileSync('server.ts', 'utf8');

// Extract the emergency endpoints block
const regex = /app\.get\("\/api\/emergency\/cases"[\s\S]*?\}\);\s*app\.get\("\/api\/emergency\/alerts"[\s\S]*?\}\);/g;
const match = content.match(regex);

if (match) {
  const block = match[0];
  content = content.replace(block, "");
  
  // Insert before Vite middleware
  content = content.replace("// Vite middleware for development", block + "\n\n  // Vite middleware for development");
  
  fs.writeFileSync('server.ts', content, 'utf8');
  console.log("Fixed server.ts");
} else {
  console.log("Could not find the emergency endpoints block.");
}
