const fs=require('fs');const path=require('path');
const root=path.resolve(__dirname,'../..');
const budgets=[
 ['public/styles/app.css',170000],['public/styles/library-core.css',80000],['public/styles/deferred-ui.css',500000],['public/styles/admin-users.css',150000],
 ['public/scripts/rebuild/features/reader/virtual-layout.mjs',275000],
 ['server/services/metadata-site-adapters.js',180000]
];
const results=budgets.map(([file,max])=>{const bytes=fs.statSync(path.join(root,file)).size;if(bytes>max)throw new Error(`${file} size ${bytes} exceeds ${max}`);return{file,bytes,max};});
console.log(JSON.stringify({pass:'v641-source-size-budget-pass',results}));
