// Three.js setup

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 1000);
camera.position.set(0, 0, 5);

const renderer = new THREE.WebGLRenderer({ alpha: true });
renderer.setSize(window.innerWidth, window.innerHeight);
document.body.appendChild(renderer.domElement);

// 3D objects
const geometry = new THREE.SphereGeometry(2, 32, 32);
const material = new THREE.MeshStandardMaterial({ color: 0x44aa88, wireframe: true });
const sphere = new THREE.Mesh(geometry, material);
scene.add(sphere);
const light = new THREE.PointLight(0xffffff, 1, 100);
light.position.set(5, 5, 5);
scene.add(light);

// GSAP ScrollTrigger setup
gsap.registerPlugin(ScrollTrigger);
const sections = gsap.utils.toArray(".section");

// Instant snapping configuration
ScrollTrigger.create({
    snap: {
        snapTo: (progress) => {
            // Calculate nearest section index
            const sectionIndex = Math.round(progress * (sections.length - 1));
            return sectionIndex / (sections.length - 1);
        },
        duration: 0.4, // Faster snap duration
        ease: "power1.inOut",
        inertia: true // Disable velocity-based smoothing
    }
});
// ✅ Create a single timeline to control camera movement
let tl = gsap.timeline({
scrollTrigger: {
trigger: ".sections-container",
start: "top top",
end: "bottom bottom",
scrub: true, // Ensures smooth transitions
}
});

// Scroll Effect (Apple-Like Animation)
let scrollPosition = 0;
window.addEventListener('scroll', () => {
scrollPosition = window.scrollY / window.innerHeight;
camera.position.z = 5 - scrollPosition/4; // Zoom Out Effect
camera.rotation.y = scrollPosition/2 * 0.5; // Rotate Camera on Scroll
});

// ✅ Move camera position smoothly based on scroll progress


// ✅ Rotate camera dynamically based on scroll

// Animation loop
function animate() {
    requestAnimationFrame(animate);
    sphere.rotation.y += 0.01;
    sphere.rotation.x += 0.005;
    renderer.render(scene, camera);
}
animate();

// Window resize handler
window.addEventListener('resize', () => {
    renderer.setSize(window.innerWidth, window.innerHeight);
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
});