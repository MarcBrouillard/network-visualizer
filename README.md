# Network Trace Visualizer

A cinematic, movie-style desktop application that visualizes network connections with ballistic paths on a world map. Features a high-tech LED blue aesthetic inspired by Tom Cruise movies like Mission Impossible.

## Features

- 🌍 **World Map Visualization** - Interactive map with high transparency and LED blue styling
- 🚀 **Ballistic Arc Animations** - Animated paths showing message routes from origin to destination
- 📍 **IP Geolocation** - Automatic geolocation of IP addresses
- 🛤️ **Traceroute Visualization** - See every hop along the network path
- 💻 **HUD-Style Interface** - Futuristic heads-up display panels
- ⚡ **Real-time Animation** - Smooth 60fps particle effects and transitions
- 📊 **Connection History** - Track recent network traces
- 🎨 **Cinematic Effects** - Scan lines, glowing elements, and pulsing markers

## Screenshots

![Network Visualizer](screenshot.png)

## Installation

### Prerequisites

- Node.js (v16 or higher)
- npm (v8 or higher)

### Setup

1. Navigate to the project directory:
```bash
cd network-visualizer
```

2. Install dependencies:
```bash
npm install
```

3. Start the application:
```bash
npm start
```

For development mode with DevTools:
```bash
npm run dev
```

## Usage

1. **Launch the application** - Run `npm start`

2. **Enter an IP address** - Type any valid IP address in the input field (e.g., `8.8.8.8` for Google DNS)

3. **Click TRACE** - The application will:
   - Geolocate the target IP
   - Execute a traceroute to find the path
   - Animate a ballistic arc from origin to your location
   - Display hop-by-hop route information

4. **View Details** - Check the HUD panels for:
   - Origin and destination locations
   - Total distance traveled
   - Number of network hops
   - Connection status
   - Trace history

## Technical Details

### Architecture

- **Electron** - Cross-platform desktop framework
- **HTML5 Canvas** - High-performance rendering
- **D3.js** - Geographic projections and mapping
- **Node.js APIs** - Traceroute and network operations

### How It Works

1. **IP Geolocation**: Uses ip-api.com to convert IP addresses to geographic coordinates
2. **Traceroute**: Executes system traceroute to discover network hops
3. **Visualization**: Renders animated arcs on a Mercator-projected world map
4. **Animation**: Uses requestAnimationFrame for smooth 60fps rendering

### File Structure

```
network-visualizer/
├── main.js              # Electron main process
├── preload.js           # IPC bridge
├── index.html           # UI structure
├── styles/
│   └── main.css         # LED blue dark theme
├── js/
│   ├── app.js           # Main application logic
│   ├── map.js           # World map rendering
│   ├── animations.js    # Arc and particle animations
│   ├── traceroute.js    # Network tracing
│   └── geolocation.js   # IP geolocation
└── package.json         # Dependencies
```

## Permissions

**Note**: Traceroute functionality may require elevated permissions on some systems:

- **Windows**: Run as Administrator (for ICMP packets)
- **macOS/Linux**: May require sudo for raw socket access

If traceroute fails, the application will display a direct path without hop information.

## API Usage

This application uses the following free APIs:

- **ip-api.com** - IP geolocation (free tier: 45 requests/minute)
- **ipify.org** - Public IP detection
- **jsdelivr.net** - World map GeoJSON data

## Customization

### Change Color Scheme

Edit `styles/main.css` and modify the CSS variables:

```css
:root {
  --bg-dark: #020814;           /* Background color */
  --cyan-primary: #00d9ff;      /* Primary accent color */
  --red-alert: #ff0055;         /* Origin marker color */
}
```

### Adjust Animation Speed

Edit `js/animations.js` and change the duration:

```javascript
duration: 3000,  // Animation duration in milliseconds
```

### Map Projection

Edit `js/map.js` to change the projection type:

```javascript
this.projection = d3.geoOrthographic()  // Globe view
// or
this.projection = d3.geoMercator()      // Flat map
```

## Troubleshooting

### Traceroute Not Working

- On Windows: Run the app as Administrator
- On macOS/Linux: Grant appropriate permissions or run with sudo
- Fallback: App will show direct path if traceroute fails

### Map Not Loading

- Check internet connection (map data loads from CDN)
- Check browser console for errors
- Fallback map will be used if loading fails

### Geolocation Errors

- Verify internet connection
- Check API rate limits (45 req/min for ip-api.com)
- Invalid IPs will show a default location

## Future Enhancements

- Real-time monitoring mode for incoming connections
- Email header parsing for automatic IP extraction
- Export visualizations as video/GIF
- Threat intelligence integration
- Sound effects toggle
- Multiple simultaneous traces
- Dark/light theme toggle

## License

MIT License - Feel free to modify and distribute

## Credits

Built with:
- [Electron](https://www.electronjs.org/)
- [D3.js](https://d3js.org/)
- [ip-api.com](https://ip-api.com/)

## Contributing

Contributions are welcome! Feel free to submit issues and pull requests.
