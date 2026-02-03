// script.js
window.onerror = function(msg, url, lineNo, columnNo, error) {
    alert("系統錯誤: " + msg + "\n行號: " + lineNo);
    return false;
};

let map, markers, sportsData, userLocation;
let fuse;
let currentFilters = ['健身房', '瑜珈教室', '游泳池', '其他'];
let userMarker, userCircle, highlightLayer;

// Icons mapping
const icons = {
    '健身房': '🏋️',
    '瑜珈教室': '🧘',
    '游泳池': '🏊',
    '其他': '🎱'
};

const categoryMap = (cat) => {
    if (cat.includes('健身房')) return '健身房';
    if (cat.includes('瑜珈教室')) return '瑜珈教室';
    if (cat.includes('游泳池')) return '游泳池';
    return '其他';
};

// Initialize Map
function initMap() {
    if (typeof L === 'undefined') {
        console.error("Leaflet is not loaded!");
        alert("地圖元件 (Leaflet) 載入失敗，請檢查網路連線。");
        return;
    }
    
    const mapContainer = document.getElementById('map');
    if (!mapContainer) {
        console.error("Map container not found!");
        return;
    }

    map = L.map('map').setView([25.0478, 121.5170], 13);

    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19,
        attribution: '&copy; <a href="http://www.openstreetmap.org/copyright">OpenStreetMap</a>'
    }).addTo(map);

    if (typeof L.markerClusterGroup === 'function') {
        markers = L.markerClusterGroup();
        map.addLayer(markers);
    } else {
        markers = L.featureGroup().addTo(map);
    }

    highlightLayer = L.layerGroup().addTo(map);
    
    // Map Events
    map.on('locationfound', (e) => {
        userLocation = e.latlng;
        const locateBtn = document.getElementById('locate-me');
        if (locateBtn) locateBtn.innerText = '📍';

        if (userMarker) map.removeLayer(userMarker);
        if (userCircle) map.removeLayer(userCircle);

        userCircle = L.circle(e.latlng, { radius: 200, color: '#2563eb', fillOpacity: 0.1 }).addTo(map);
        userMarker = L.marker(e.latlng).addTo(map).bindPopup("你在這裡").openPopup();
        
        renderMarkers();
        alert("已成功取得你的位置！");
    });

    map.on('locationerror', (e) => {
        const locateBtn = document.getElementById('locate-me');
        if (locateBtn) locateBtn.innerText = '📍';
        alert("定位失敗：" + e.message + "\n請確保已開啟瀏覽器定位權限，或檢查是否使用 HTTPS 連線。");
    });

    map.on('moveend', () => {
        if (document.getElementById('toggle-bounds').checked) {
            renderMarkers();
        }
    });

    // Fix for map display
    setTimeout(() => {
        map.invalidateSize();
    }, 200);
}

// Haversine distance
function getDistance(lat1, lon1, lat2, lon2) {
    const R = 6371; // km
    const dLat = (lat2 - lat1) * Math.PI / 180;
    const dLon = (lon2 - lon1) * Math.PI / 180;
    const a = Math.sin(dLat/2) * Math.sin(dLat/2) +
              Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
              Math.sin(dLon/2) * Math.sin(dLon/2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
    return R * c;
}

// Load Data
async function loadData() {
    try {
        const response = await fetch('sports.geojson');
        if (!response.ok) throw new Error(`HTTP error! status: ${response.status}`);
        sportsData = await response.json();
        
        const searchData = sportsData.features.map(f => ({
            ...f.properties,
            coords: f.geometry.coordinates
        }));
        
        fuse = new Fuse(searchData, {
            keys: ['name', 'address', 'district'],
            threshold: 0.3
        });

        renderMarkers();
        if (map) map.invalidateSize();
    } catch (err) {
        console.error("Failed to load sports data:", err);
    }
}

function renderMarkers() {
    if (!map || !markers || !sportsData) return;
    
    markers.clearLayers();
    const radius = parseFloat(document.getElementById('radius-range').value);
    const filterNear = document.getElementById('toggle-near').checked;
    const filterBounds = document.getElementById('toggle-bounds').checked;
    
    let bounds = null;
    try {
        bounds = map.getBounds();
    } catch (e) {}
    
    const results = [];

    sportsData.features.forEach(feature => {
        const props = feature.properties;
        const coords = feature.geometry.coordinates;
        const cat = categoryMap(props.category);

        if (!currentFilters.includes(cat)) return;

        const latlng = L.latLng(coords[1], coords[0]);
        if (filterBounds && bounds && !bounds.contains(latlng)) return;

        let dist = null;
        if (userLocation) {
            dist = getDistance(userLocation.lat, userLocation.lng, coords[1], coords[0]);
        }

        if (filterNear && (!userLocation || dist > radius)) return;

        // Custom marker with icon - 修正 Anchor 確保精準對齊
        const marker = L.marker([coords[1], coords[0]], {
            icon: L.divIcon({
                html: `<div class="custom-marker">${icons[cat] || '📍'}</div>`,
                className: 'custom-div-icon',
                iconSize: [30, 30],
                iconAnchor: [15, 15]
            })
        });

        marker.on('mouseover', function (e) {
            this.bindPopup(`<strong>${props.name}</strong><br>${props.category}<br>${props.address}`).openPopup();
        });

        marker.on('click', () => showDetail(props, coords));

        markers.addLayer(marker);
        results.push({ props, coords, dist });
    });

    updateResultsList(results);
}

function updateResultsList(results) {
    const list = document.getElementById('results-list');
    const count = document.getElementById('result-count');
    if (!list || !count) return;

    if (userLocation) {
        results.sort((a, b) => a.dist - b.dist);
    }

    list.innerHTML = '';
    count.innerText = results.length;

    results.forEach(item => {
        const div = document.createElement('div');
        div.className = 'result-item';
        div.innerHTML = `
            <h4>${item.props.name}</h4>
            <p>${item.props.address}</p>
            ${item.dist !== null ? `<span class="distance-tag">${item.dist.toFixed(2)} km</span>` : ''}
        `;
        div.onclick = () => {
            map.flyTo([item.coords[1], item.coords[0]], 16);
            showDetail(item.props, item.coords);
            flashLocation([item.coords[1], item.coords[0]]);
        };
        list.appendChild(div);
    });
}

function flashLocation(latlng) {
    if (!highlightLayer || !map) return;
    highlightLayer.clearLayers();
    
    // 使用 L.Marker 配合 L.divIcon 來實作閃爍，這樣定位最精準
    const flashMarker = L.marker(latlng, {
        icon: L.divIcon({
            html: '<div class="flash-effect-ring"></div>',
            className: 'flash-container',
            iconSize: [40, 40],
            iconAnchor: [20, 20]
        }),
        interactive: false,
        zIndexOffset: 1000
    }).addTo(highlightLayer);

    setTimeout(() => {
        if (highlightLayer.hasLayer(flashMarker)) {
            highlightLayer.removeLayer(flashMarker);
        }
    }, 3000);
}

function showDetail(props, coords) {
    const panel = document.getElementById('detail-panel');
    const content = document.getElementById('detail-content');
    if (!panel || !content) return;
    
    panel.classList.remove('hidden');
    
    const googleMapsUrl = `https://www.google.com/maps/dir/?api=1&destination=${coords[1]},${coords[0]}`;
    const telLink = props.tel ? `tel:${props.tel.replace(/\D/g,'')}` : '#';

    content.innerHTML = `
        <div class="detail-header">
            <h2>${props.name}</h2>
            <span class="badge">${props.category}</span>
        </div>
        <div class="detail-info">
            <p><strong>地址</strong> ${props.address} (${props.district})</p>
            <p><strong>電話</strong> ${props.tel || '無'} ${props.ext ? '分機 ' + props.ext : ''}</p>
            <p><strong>行動電話</strong> ${props.mobile || '無'}</p>
            <p><strong>所屬單位</strong> ${props.dept}</p>
            <p><strong>經營主體</strong> ${props.entity}</p>
        </div>
        <div class="action-buttons">
            <a href="${googleMapsUrl}" target="_blank" class="btn btn-primary">Google 地圖導航</a>
            ${props.tel ? `<a href="${telLink}" class="btn">撥打電話</a>` : ''}
            <button class="btn" onclick="navigator.clipboard.writeText('${props.address}')">複製地址</button>
        </div>
    `;
}

// UI Event Listeners
document.addEventListener('DOMContentLoaded', () => {
    document.getElementById('category-filters').addEventListener('change', (e) => {
        const checkboxes = document.querySelectorAll('#category-filters input');
        currentFilters = Array.from(checkboxes).filter(i => i.checked).map(i => i.value);
        renderMarkers();
    });

    document.getElementById('radius-range').addEventListener('input', (e) => {
        document.getElementById('radius-value').innerText = `${e.target.value} km`;
        renderMarkers();
    });

    document.getElementById('toggle-near').addEventListener('change', renderMarkers);
    document.getElementById('toggle-bounds').addEventListener('change', renderMarkers);

    document.getElementById('locate-me').addEventListener('click', () => {
        if (!map) return;
        document.getElementById('locate-me').innerText = '⌛';
        map.locate({setView: true, maxZoom: 16});
    });

    document.getElementById('search-input').addEventListener('input', (e) => {
        const val = e.target.value;
        if (val.length < 2) {
            renderMarkers();
            return;
        }
        if (!fuse) return;
        
        const results = fuse.search(val);
        markers.clearLayers();
        
        const listResults = [];
        results.forEach(res => {
            const item = res.item;
            const marker = L.marker([item.coords[1], item.coords[0]], {
                icon: L.divIcon({
                    html: `<div class="custom-marker">${icons[categoryMap(item.category)] || '📍'}</div>`,
                    className: 'custom-div-icon',
                    iconSize: [30, 30],
                    iconAnchor: [15, 15]
                })
            });
            marker.on('click', () => showDetail(item, item.coords));
            markers.addLayer(marker);
            
            let dist = userLocation ? getDistance(userLocation.lat, userLocation.lng, item.coords[1], item.coords[0]) : null;
            listResults.push({ props: item, coords: item.coords, dist });
        });
        
        updateResultsList(listResults);
        if (results.length > 0) {
            const first = results[0].item;
            map.panTo([first.coords[1], first.coords[0]]);
        }
    });

    document.getElementById('close-detail').onclick = () => {
        document.getElementById('detail-panel').classList.add('hidden');
    };

    document.getElementById('reset-map').onclick = () => {
        if (map) map.setView([25.0478, 121.5170], 13);
    };

    document.getElementById('fix-map').onclick = () => {
        if (map) {
            map.invalidateSize();
            renderMarkers();
        }
    };
});

window.onload = () => {
    initMap();
    loadData();
};
