export default {base:'./',build:{target:'es2022',sourcemap:true,rollupOptions:{output:{manualChunks:id=>id.includes('node_modules/three')?'three':undefined}}}};
