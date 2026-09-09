const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),ts=require('typescript');
module.exports=function loader(overrides={}) {
 const cache=new Map(); const root=path.resolve(__dirname,'..');
 function load(file){file=path.resolve(root,file);if(cache.has(file))return cache.get(file).exports;const mod={exports:{}};cache.set(file,mod);
 const text=ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,esModuleInterop:true}}).outputText;
 const req=(id)=>{if(Object.hasOwn(overrides,id))return overrides[id];if(id.startsWith('@/'))return load(id.slice(2)+'.ts');if(id.startsWith('.'))return load(path.resolve(path.dirname(file),id)+'.ts');return require(id);};
 vm.runInThisContext('(function(require,module,exports){'+text+'\n})',{filename:file})(req,mod,mod.exports);return mod.exports;
 }return load;
};
