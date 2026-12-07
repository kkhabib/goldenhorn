// Landscape-always view. iOS home-screen apps can't lock orientation, so in portrait
// the whole game is drawn rotated 90° and touch coordinates are mapped back.
export const view = {
  W: innerWidth, H: innerHeight, rot: false,
  update() {
    const sw = innerWidth, sh = innerHeight;
    this.rot = sh > sw;
    this.W = this.rot ? sh : sw; this.H = this.rot ? sw : sh;
    const app = document.getElementById('app');
    app.style.width = this.W + 'px'; app.style.height = this.H + 'px';
    app.style.transform = this.rot ? `translateX(${sw}px) rotate(90deg)` : 'none';
    document.body.classList.toggle('rot', this.rot);
    document.body.classList.toggle('compact', this.H <= 400); document.body.classList.toggle('narrow', this.W <= 760);
  },
  // screen (client) coordinates -> game coordinates
  local(cx, cy) { return this.rot ? [cy, innerWidth - cx] : [cx, cy]; },
};
