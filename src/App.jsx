import React, { useState, useEffect, useMemo, useRef } from 'react';
import { Search, Plus, Trash2, Pickaxe, Package, ArrowRight, Loader2, AlertCircle, Upload, Download } from 'lucide-react';

// Komponen Pembantu untuk menampilkan Gambar Item Minecraft
const ItemImage = ({ name }) => {
  const [src, setSrc] = useState(`https://assets.mcasset.cloud/1.21.1/assets/minecraft/textures/item/${name}.png`);
  const [fallbackCount, setFallbackCount] = useState(0);

  const handleError = () => {
    // Jika gambar item tidak ditemukan, coba cari di folder block
    if (fallbackCount === 0) {
      setSrc(`https://assets.mcasset.cloud/1.21.1/assets/minecraft/textures/block/${name}.png`);
      setFallbackCount(1);
    } 
    // Jika ada _top atau _front untuk beberapa block spesifik (misal: crafter_top)
    else if (fallbackCount === 1) {
      setSrc(`https://assets.mcasset.cloud/1.21.1/assets/minecraft/textures/block/${name}_top.png`);
      setFallbackCount(2);
    }
    // Jika semua gagal, akan merender ikon Package bawaan
    else {
      setSrc('error');
    }
  };

  if (src === 'error' || !name) {
    return <Package className="w-6 h-6 text-neutral-500" />;
  }

  return (
    <img 
      src={src} 
      onError={handleError} 
      alt={name}
      className="w-8 h-8 object-contain"
      style={{ imageRendering: 'pixelated' }} 
    />
  );
};


export default function App() {
  const [itemsMap, setItemsMap] = useState({});
  const [itemsList, setItemsList] = useState([]);
  const [recipesMap, setRecipesMap] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedItems, setSelectedItems] = useState([]); // { id, count }
  const [checkedMaterials, setCheckedMaterials] = useState(new Set()); // Menyimpan ID item yang sudah dicentang
  const fileInputRef = useRef(null);
  
  // Ambil data dari PrismarineJS (Diperbarui ke 1.21.1)
  useEffect(() => {
    const fetchData = async () => {
      try {
        setLoading(true);
        const [itemsRes, recipesRes] = await Promise.all([
          fetch('https://raw.githubusercontent.com/PrismarineJS/minecraft-data/master/data/pc/1.21.1/items.json'),
          fetch('https://raw.githubusercontent.com/PrismarineJS/minecraft-data/master/data/pc/1.21.1/recipes.json')
        ]);

        if (!itemsRes.ok || !recipesRes.ok) throw new Error('Gagal mengambil data dari API');

        const itemsData = await itemsRes.json();
        const recipesData = await recipesRes.json();

        const iMap = {};
        itemsData.forEach(item => {
          iMap[item.id] = item;
        });

        setItemsMap(iMap);
        setItemsList(itemsData);
        setRecipesMap(recipesData);
        setLoading(false);
      } catch (err) {
        setError(err.message);
        setLoading(false);
      }
    };

    fetchData();
  }, []);

  const filteredItems = useMemo(() => {
    if (!searchQuery.trim()) return [];
    return itemsList
      .filter(item => item.displayName.toLowerCase().includes(searchQuery.toLowerCase()) || item.name.toLowerCase().includes(searchQuery.toLowerCase()))
      .slice(0, 10);
  }, [searchQuery, itemsList]);

  const extractIngredients = (recipe) => {
    const ingMap = {};
    const addIngredient = (id) => {
      if (id === null || id === undefined) return;
      const actualId = Array.isArray(id) ? id[0] : id;
      ingMap[actualId] = (ingMap[actualId] || 0) + 1;
    };

    if (recipe.inShape) {
      recipe.inShape.forEach(row => {
        if (Array.isArray(row)) row.forEach(addIngredient);
      });
    } else if (recipe.ingredients) {
      recipe.ingredients.forEach(addIngredient);
    }
    return ingMap;
  };

  const calculateBaseMaterials = () => {
    const totals = {};
    const getMaterialsRecursive = (itemId, neededCount, visitedPath) => {
      if (visitedPath.has(itemId)) {
        totals[itemId] = (totals[itemId] || 0) + neededCount;
        return;
      }
      const itemRecipes = recipesMap[itemId];
      if (!itemRecipes || itemRecipes.length === 0) {
        totals[itemId] = (totals[itemId] || 0) + neededCount;
        return;
      }
      const recipe = itemRecipes[0];
      const yieldCount = recipe.result?.count || 1;
      const craftsNeeded = Math.ceil(neededCount / yieldCount);
      const ingredients = extractIngredients(recipe);
      const newPath = new Set(visitedPath);
      newPath.add(itemId);

      Object.entries(ingredients).forEach(([ingId, ingCountPerCraft]) => {
        const totalIngNeeded = ingCountPerCraft * craftsNeeded;
        getMaterialsRecursive(parseInt(ingId), totalIngNeeded, newPath);
      });
    };

    selectedItems.forEach(target => {
      getMaterialsRecursive(target.id, target.count, new Set());
    });
    return totals;
  };

  const addItem = (item) => {
    setSelectedItems(prev => {
      const existing = prev.find(i => i.id === item.id);
      if (existing) {
        return prev.map(i => i.id === item.id ? { ...i, count: i.count + 1 } : i);
      }
      return [...prev, { id: item.id, count: 1 }];
    });
    setSearchQuery('');
  };

  const removeItem = (id) => {
    setSelectedItems(prev => prev.filter(i => i.id !== id));
  };

  const updateCount = (id, newCount) => {
    if (newCount < 1) return;
    setSelectedItems(prev => prev.map(i => i.id === id ? { ...i, count: parseInt(newCount) } : i));
  };

  const toggleCheck = (id) => {
    setCheckedMaterials(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const formatQuantity = (total, stackSize = 64) => {
    const itemsPerSB = 27 * stackSize;
    const sb = Math.floor(total / itemsPerSB);
    const remainingAfterSB = total % itemsPerSB;
    const st = Math.floor(remainingAfterSB / stackSize);
    const pcs = remainingAfterSB % stackSize;

    const parts = [];
    if (sb > 0) parts.push(`${sb} SB`);
    if (st > 0) parts.push(`${st} St`);
    if (pcs > 0 || (sb === 0 && st === 0)) parts.push(`${pcs} Pcs`);

    return parts.join(', ');
  };

  const handleFileUpload = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    
    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const fileContent = event.target.result.replace(/^\uFEFF/, '');
        const newItems = [];
        const normalize = (str) => {
          if (!str) return '';
          return str.toLowerCase().replace(/^minecraft:/, '').replace(/[^a-z0-9]/g, '');
        };

        if (file.name.endsWith('.json')) {
          let data = JSON.parse(fileContent);
          let itemArray = [];

          if (data && data.Materials && Array.isArray(data.Materials)) {
            itemArray = data.Materials;
          } else if (Array.isArray(data)) {
            itemArray = data;
          } else if (typeof data === 'object' && data !== null) {
            const arrayProp = Object.values(data).find(val => Array.isArray(val));
            if (arrayProp) itemArray = arrayProp;
            else itemArray = Object.entries(data).map(([key, val]) => ({ name: key, count: typeof val === 'number' ? val : (val.count || 1) }));
          }

          if (itemArray.length === 0) throw new Error("Format JSON tidak dikenali atau file kosong.");
          
          itemArray.forEach(item => {
            const rawName = item.Item || item.item || item.name || item.id;
            const rawCount = item.Total !== undefined ? item.Total : (item.total ?? item.count ?? item.amount ?? 1);
            if (!rawName) return;

            const normName = normalize(String(rawName));
            let foundItem = itemsList.find(i => normalize(i.displayName) === normName || normalize(i.name) === normName);

            if (foundItem) newItems.push({ id: foundItem.id, count: parseInt(rawCount, 10) || 1 });
          });

        } else if (file.name.endsWith('.csv')) {
          const lines = fileContent.split(/\r?\n/);
          if (lines.length < 2) throw new Error("File CSV kosong atau tidak valid");
          
          const headerLine = lines[0];
          const delimiter = headerLine.includes(';') ? ';' : ',';
          const headers = headerLine.split(delimiter).map(h => h.replace(/["']/g, '').trim().toLowerCase());
          
          const itemIdx = headers.indexOf('item') !== -1 ? headers.indexOf('item') : headers.indexOf('name');
          let countIdx = headers.indexOf('total');
          if (countIdx === -1) countIdx = headers.indexOf('count');
          if (countIdx === -1) countIdx = headers.indexOf('missing');

          if (itemIdx === -1 || countIdx === -1) throw new Error(`Format CSV tidak dikenali.`);

          for (let i = 1; i < lines.length; i++) {
            if (!lines[i].trim()) continue;
            const cols = lines[i].split(delimiter);
            if (cols.length <= Math.max(itemIdx, countIdx)) continue;

            const rawName = cols[itemIdx].replace(/["']/g, '').trim();
            const rawCount = cols[countIdx].replace(/["',]/g, '').trim();

            const itemName = normalize(rawName);
            const itemCount = parseInt(rawCount, 10);

            if (!itemName || isNaN(itemCount) || itemCount <= 0) continue;

            const foundItem = itemsList.find(item => normalize(item.displayName) === itemName || normalize(item.name) === itemName);
            if (foundItem) newItems.push({ id: foundItem.id, count: itemCount });
          }
        }

        if (newItems.length === 0) {
          alert("Tidak ada item yang cocok ditemukan dalam file.");
          return;
        }

        setSelectedItems(prev => {
          const merged = [...prev];
          newItems.forEach(newItem => {
            const existingIndex = merged.findIndex(i => i.id === newItem.id);
            if (existingIndex >= 0) merged[existingIndex].count += newItem.count;
            else merged.push(newItem);
          });
          return merged;
        });
        if (fileInputRef.current) fileInputRef.current.value = '';
        
      } catch (err) {
        alert(err.message || "Gagal membaca file. Pastikan formatnya benar.");
      }
    };
    reader.readAsText(file);
  };

  const exportToCSV = () => {
    const baseMaterials = calculateBaseMaterials();
    if (Object.keys(baseMaterials).length === 0) return;

    let csvContent = "Item,Total (Pcs),Format Quantity,Status\n";
    
    Object.entries(baseMaterials)
      .sort((a, b) => b[1] - a[1])
      .forEach(([id, count]) => {
        const itemData = itemsMap[id];
        const name = itemData?.displayName || `Item #${id}`;
        const stackSize = itemData?.stackSize || 64;
        const formatted = formatQuantity(count, stackSize);
        const status = checkedMaterials.has(id) ? 'Selesai' : 'Belum';
        csvContent += `"${name}",${count},"${formatted}","${status}"\n`;
      });

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', 'material_dasar_minecraft.csv');
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-neutral-900 flex flex-col items-center justify-center text-white font-sans">
        <Loader2 className="w-12 h-12 animate-spin text-green-500 mb-4" />
        <h2 className="text-xl font-bold">Memuat Data Minecraft...</h2>
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen bg-neutral-900 flex flex-col items-center justify-center text-white font-sans p-6">
        <AlertCircle className="w-16 h-16 text-red-500 mb-4" />
        <h2 className="text-2xl font-bold mb-2">Terjadi Kesalahan</h2>
        <p className="text-neutral-400 text-center max-w-md">{error}</p>
      </div>
    );
  }

  const baseMaterials = calculateBaseMaterials();

  return (
    <div className="min-h-screen bg-neutral-950 text-neutral-100 font-sans p-4 md:p-8">
      <div className="max-w-5xl mx-auto space-y-8">
        
        {/* Header */}
        <div className="text-center space-y-2">
          <div className="flex items-center justify-center space-x-3 text-green-500">
            <Pickaxe className="w-10 h-10" />
            <h1 className="text-3xl md:text-4xl font-extrabold tracking-tight text-white">
              Kalkulator Material Minecraft
            </h1>
          </div>
          <p className="text-neutral-400">Rencanakan material build Anda dengan efisien.</p>
        </div>

        {/* LAYOUT VERTICAL (ATAS & BAWAH) */}
        <div className="flex flex-col gap-8">
          
          {/* ATAS: Input & Daftar Item */}
          <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-6 shadow-xl flex flex-col">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-xl font-bold flex items-center">
                <Package className="w-5 h-5 mr-2 text-blue-400" />
                Daftar Item / Bangunan Target
              </h2>
              <div>
                <input 
                  type="file" 
                  accept=".json,.csv" 
                  ref={fileInputRef} 
                  onChange={handleFileUpload} 
                  className="hidden" 
                />
                <button 
                  onClick={() => fileInputRef.current?.click()}
                  className="flex items-center text-sm bg-neutral-800 hover:bg-neutral-700 text-neutral-300 px-3 py-1.5 rounded-lg border border-neutral-700 transition cursor-pointer"
                  title="Upload JSON atau CSV"
                >
                  <Upload className="w-4 h-4 mr-2" />
                  Import File
                </button>
              </div>
            </div>
            
            {/* Search Box */}
            <div className="relative mb-6">
              <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                <Search className="h-5 w-5 text-neutral-500" />
              </div>
              <input
                type="text"
                className="w-full bg-neutral-800 border border-neutral-700 text-white rounded-lg pl-10 pr-4 py-3 focus:outline-none focus:ring-2 focus:ring-green-500 transition"
                placeholder="Cari item manual (contoh: Diamond Pickaxe)..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
              
              {/* Hasil Pencarian */}
              {filteredItems.length > 0 && (
                <div className="absolute z-10 w-full mt-2 bg-neutral-800 border border-neutral-700 rounded-lg shadow-lg overflow-hidden">
                  {filteredItems.map(item => (
                    <button
                      key={item.id}
                      className="w-full text-left px-4 py-3 hover:bg-neutral-700 flex items-center justify-between border-b border-neutral-700/50 last:border-0 transition"
                      onClick={() => addItem(item)}
                    >
                      <div className="flex items-center">
                        <ItemImage name={item.name} />
                        <span className="ml-3">{item.displayName}</span>
                      </div>
                      <Plus className="w-4 h-4 text-green-400" />
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* List Target Item - Dibatasi tingginya agar tidak memakan ruang ke bawah */}
            <div className="overflow-y-auto max-h-[30vh] space-y-2 pr-2 custom-scrollbar">
              {selectedItems.length === 0 ? (
                <div className="text-center py-8 text-neutral-500 border-2 border-dashed border-neutral-800 rounded-xl">
                  <p>Belum ada item.</p>
                  <p className="text-sm mt-1">Gunakan Import File (dari Litematica) atau cari manual di atas.</p>
                </div>
              ) : (
                selectedItems.map(target => {
                  const itemData = itemsMap[target.id];
                  return (
                    <div key={target.id} className="flex items-center justify-between bg-neutral-800 p-2.5 rounded-lg border border-neutral-700">
                      <div className="flex items-center font-medium text-white truncate pr-4">
                        <ItemImage name={itemData?.name} />
                        <span className="ml-3">{itemData?.displayName || 'Unknown Item'}</span>
                      </div>
                      <div className="flex items-center space-x-3">
                        <input
                          type="number"
                          min="1"
                          value={target.count}
                          onChange={(e) => updateCount(target.id, e.target.value)}
                          className="w-20 bg-neutral-900 border border-neutral-600 rounded px-2 py-1 text-right focus:outline-none focus:border-green-500"
                        />
                        <button 
                          onClick={() => removeItem(target.id)}
                          className="p-1.5 text-red-400 hover:bg-red-500/20 rounded-lg transition"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* BAWAH: Hasil Material Dasar (List Menyamping) */}
          <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-6 shadow-xl flex flex-col relative overflow-hidden">
            <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-green-500 to-emerald-400"></div>
            
            <div className="flex flex-col sm:flex-row sm:items-center justify-between mb-6 space-y-4 sm:space-y-0">
              <h2 className="text-xl font-bold flex items-center">
                <ArrowRight className="w-5 h-5 mr-2 text-green-400" />
                Raw Materials (Material Dasar)
              </h2>
              {Object.keys(baseMaterials).length > 0 && (
                <div className="flex space-x-3">
                  <div className="text-sm flex items-center text-neutral-400 px-3 border border-neutral-700 rounded-lg">
                    <span className="text-green-400 font-bold mr-1">{checkedMaterials.size}</span> / {Object.keys(baseMaterials).length} Selesai
                  </div>
                  <button 
                    onClick={exportToCSV}
                    className="flex items-center text-sm bg-green-600/20 hover:bg-green-600/40 text-green-400 px-3 py-1.5 rounded-lg border border-green-500/30 transition cursor-pointer"
                  >
                    <Download className="w-4 h-4 mr-2" />
                    Ekspor CSV
                  </button>
                </div>
              )}
            </div>

            {Object.keys(baseMaterials).length === 0 ? (
              <div className="flex-1 flex items-center justify-center text-neutral-500 py-10">
                <p>Tambahkan item di atas untuk melihat bahan dasar...</p>
              </div>
            ) : (
              <div className="flex flex-col space-y-2 overflow-y-auto">
                {Object.entries(baseMaterials)
                  .sort((a, b) => b[1] - a[1]) // Urutkan berdasarkan jumlah terbanyak
                  .map(([id, count]) => {
                  
                  const itemData = itemsMap[id];
                  const stackSize = itemData?.stackSize || 64;
                  const isChecked = checkedMaterials.has(id);

                  return (
                    <label 
                      key={id} 
                      className={`flex items-center p-3 sm:p-4 rounded-xl border transition-all cursor-pointer select-none group
                        ${isChecked 
                          ? 'bg-green-900/10 border-green-800/50 opacity-50' 
                          : 'bg-neutral-800/50 border-neutral-700 hover:bg-neutral-800'}`}
                    >
                      {/* 1. Gambar Block/Item */}
                      <div className="flex-shrink-0 w-12 h-12 flex items-center justify-center bg-neutral-900/80 rounded-lg mr-4 border border-neutral-700/50">
                        <ItemImage name={itemData?.name} />
                      </div>

                      {/* 2. Nama Item */}
                      <div className="flex-1 min-w-0 pr-4">
                        <div className={`font-bold text-lg truncate ${isChecked ? 'line-through text-neutral-400' : 'text-white'}`}>
                          {itemData?.displayName || `Item #${id}`}
                        </div>
                      </div>

                      {/* 3. Keterangan Jumlah (SB, St, Pcs & Total) */}
                      <div className="text-right pr-4 sm:pr-6 flex flex-col justify-center">
                        <div className={`font-black tracking-wide ${isChecked ? 'text-green-600' : 'text-green-400'}`}>
                          {formatQuantity(count, stackSize)}
                        </div>
                        <div className="text-xs font-medium text-neutral-500">
                          ({count} Total)
                        </div>
                      </div>

                      {/* 4. Checkbox */}
                      <div className="flex-shrink-0 pl-4 border-l border-neutral-700 flex items-center">
                        <div className="relative flex items-center justify-center w-6 h-6">
                          <input
                            type="checkbox"
                            checked={isChecked}
                            onChange={() => toggleCheck(id)}
                            className="peer appearance-none w-6 h-6 border-2 border-neutral-500 rounded bg-neutral-900 checked:bg-green-500 checked:border-green-500 cursor-pointer transition-colors"
                          />
                          <svg
                            className="absolute w-4 h-4 text-white pointer-events-none opacity-0 peer-checked:opacity-100 transition-opacity"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="3"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          >
                            <polyline points="20 6 9 17 4 12" />
                          </svg>
                        </div>
                      </div>

                    </label>
                  );
                })}
              </div>
            )}
          </div>

        </div>
      </div>
      
      {/* CSS Khusus untuk scrollbar agar lebih rapi */}
      <style dangerouslySetInnerHTML={{__html: `
        .custom-scrollbar::-webkit-scrollbar {
          width: 6px;
        }
        .custom-scrollbar::-webkit-scrollbar-track {
          background: #171717; 
          border-radius: 4px;
        }
        .custom-scrollbar::-webkit-scrollbar-thumb {
          background: #3f3f46; 
          border-radius: 4px;
        }
        .custom-scrollbar::-webkit-scrollbar-thumb:hover {
          background: #52525b; 
        }
      `}} />
    </div>
  );
}