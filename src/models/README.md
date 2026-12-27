# Passat B9

The three `b9-*.bin` files contain adapted exterior geometry from [Volkswagen Passat MK9 (B9) 2023](https://sketchfab.com/3d-models/volkswagen-passat-mk9-b9-2023-b3af4f6996cb474ba82260a0dbdf7043) by [Merc_TV](https://sketchfab.com/szymonpasterczyk) on Sketchfab, licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).

Andreas Boehler Studio selected the standard bodywork, mirrored the front passenger door for the driver's side, rebuilt normals and simplified and compressed the exterior by material. The game adds the wheels, lights, materials, badges and HILTI graphics at runtime. See the [in-game credit](../../public/modellnachweis.html).

## Rebuilding the three variants

The game uses the included binaries. To regenerate them, download the **original** GLB from the link above, extract the archive outside the source tree, and run these commands from the project root with the development dependencies installed.

```sh
node scripts/build-b9.mjs "/path/to/model (4).glb"
node --test qa/passat.test.js
```

`src/b9.js` loads a single variant per active device profile. Eco is used for power saving and modest devices on Auto. Other phones use the intermediate geometry even at Ultra. Higher-end desktops use the full geometry. A failed transfer falls back to the procedural Passat for that profile until reload.
