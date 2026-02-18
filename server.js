const express = require('express');
const fs = require('fs');
const path = require('path');
const cors = require('cors');

const app = express();
app.use(cors());
app.use(express.static(__dirname));

const CATEGORIES = {
    'album_covers': 'Album Covers',
    'film_posters': 'Film Posters',
    'advertising': 'Advertising',
    'magazines': 'Magazines'
};

// Extract date from folder name (format: Name(YYYY.M.D) or Name（YYYY.M.D）)
function extractDate(folderName) {
    // Match both English and Chinese parentheses
    const match = folderName.match(/[（(](\d{4})\.(\d{1,2})\.(\d{1,2})[）)]/);
    if (match) {
        return new Date(match[1], match[2] - 1, match[3]);
    }
    return new Date(0);
}

// Clean folder name (remove date part - both English and Chinese parentheses)
function cleanFolderName(folderName) {
    return folderName.replace(/\s*[（(].*[）)]\s*$/, '').trim();
}

// API: Get all categories
app.get('/api/categories', (req, res) => {
    const categories = Object.entries(CATEGORIES).map(([key, name]) => ({
        id: key,
        name: name
    }));
    res.json(categories);
});

// API: Get albums in a category with pagination (sorted by date)
app.get('/api/category/:categoryId', (req, res) => {
    const categoryId = req.params.categoryId;
    const page = parseInt(req.query.page) || 1;
    const pageSize = parseInt(req.query.pageSize) || 12;
    
    const categoryPath = path.join(__dirname, categoryId);
    
    if (!fs.existsSync(categoryPath)) {
        return res.status(404).json({ error: 'Category not found' });
    }
    
    try {
        const folders = fs.readdirSync(categoryPath)
            .filter(file => {
                const fullPath = path.join(categoryPath, file);
                return fs.statSync(fullPath).isDirectory() && !file.startsWith('.');
            })
            // Sort by date (newest first)
            .sort((a, b) => extractDate(b) - extractDate(a));
        
        const albums = folders.map(folder => {
            const folderPath = path.join(categoryPath, folder);
            const files = fs.readdirSync(folderPath)
                .filter(f => /\.(jpg|jpeg|png|webp)$/i.test(f) && !f.startsWith('.'));
            
            // Find cover image
            let coverFile = files.find(f => f.toLowerCase() === '封面.jpg' || f.toLowerCase() === '封面.png');
            if (!coverFile) coverFile = files[0];
            
            return {
                id: folder,
                name: cleanFolderName(folder),
                folder: folder,
                cover: coverFile ? `${categoryId}/${folder}/${coverFile}` : null,
                photoCount: files.length
            };
        });
        
        // Pagination
        const total = albums.length;
        const totalPages = Math.ceil(total / pageSize);
        const start = (page - 1) * pageSize;
        const end = start + pageSize;
        const paginatedAlbums = albums.slice(start, end);
        
        res.json({
            albums: paginatedAlbums,
            pagination: {
                page,
                pageSize,
                total,
                totalPages
            }
        });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// API: Get all photos in an album
app.get('/api/category/:categoryId/album/:albumId', (req, res) => {
    const { categoryId, albumId } = req.params;
    const albumPath = path.join(__dirname, categoryId, albumId);
    
    if (!fs.existsSync(albumPath)) {
        return res.status(404).json({ error: 'Album not found' });
    }
    
    try {
        const files = fs.readdirSync(albumPath)
            .filter(file => /\.(jpg|jpeg|png|webp)$/i.test(file) && !file.startsWith('.'))
            .sort();
        
        const photos = files.map(file => ({
            name: file,
            path: `${categoryId}/${albumId}/${file}`
        }));
        
        res.json(photos);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// API: Get statistics
app.get('/api/stats', (req, res) => {
    try {
        let totalPhotos = 0;
        let totalSize = 0;
        let totalAlbums = 0;
        
        Object.keys(CATEGORIES).forEach(category => {
            const categoryPath = path.join(__dirname, category);
            if (fs.existsSync(categoryPath)) {
                const folders = fs.readdirSync(categoryPath)
                    .filter(f => {
                        const fullPath = path.join(categoryPath, f);
                        return fs.statSync(fullPath).isDirectory() && !f.startsWith('.');
                    });
                
                totalAlbums += folders.length;
                
                folders.forEach(folder => {
                    const folderPath = path.join(categoryPath, folder);
                    const files = fs.readdirSync(folderPath)
                        .filter(f => /\.(jpg|jpeg|png|webp)$/i.test(f) && !f.startsWith('.'));
                    
                    totalPhotos += files.length;
                    
                    files.forEach(file => {
                        const filePath = path.join(folderPath, file);
                        const stats = fs.statSync(filePath);
                        totalSize += stats.size;
                    });
                });
            }
        });
        
        res.json({
            totalPhotos,
            totalAlbums,
            totalSize: (totalSize / 1024 / 1024).toFixed(2) + ' MB'
        });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
    console.log(`✓ Server running at http://localhost:${PORT}`);
    console.log(`✓ Loaded ${Object.keys(CATEGORIES).length} categories`);
});
