varying vec2 vUv;
uniform sampler2D uSpaceTexture;
uniform vec2 uResolution;
// The view comes from a regular Three.js PerspectiveCamera, so it can move in 3D.
uniform vec3 uCamPos;      // camera position in Three.js world space
uniform mat3 uCamBasis;    // camera-to-world rotation (right, up, back columns)
uniform float uTanHalfFov; // tan(vertical fov / 2)

#define MAX_ITERATIONS 256
#define STEP_SIZE 0.1
// Far from the hole the bending is tiny, so the ray can take bigger steps there.
// Steps stay at STEP_SIZE within one unit of the disk, so the disk looks the same.
#define MAX_STEP_SCALE 3.0
// Once a ray is this far out and heading away, nothing else can happen to it.
#define ESCAPE_RADIUS 20.0
#define PI 3.1415926535897932384626433832795
#define TAU 6.283185307179586476925286766559

// The shader's world is mirrored on X compared to Three.js (the original fixed camera
// had screen-right = +X while looking down +Z). Mirroring keeps the disk spinning the
// same way and the bright Doppler side on the same side of the screen as before.
const vec3 MIRROR_X = vec3(-1.0, 1.0, 1.0);
const vec3 blackholePos = vec3(0.0, 0.0, 0.0);
float innerDiskRadius = 2.0;
float outerDiskRadius = 5.0;
float diskTwist = 10.0;
float flowRate = 0.6;

float hash(float n) { 
    return fract(sin(n) * 753.5453123); 
}

float noise(vec3 x) {
    vec3 p = floor(x);
    vec3 f = fract(x);
    f = f * f * (3.0 - 2.0 * f);
    float n = p.x + p.y * 157.0 + 113.0 * p.z;

    return mix(mix(mix(hash(n + 0.0), hash(n + 1.0), f.x),
        mix(hash(n + 157.0), hash(n + 158.0), f.x), f.y),
        mix(mix(hash(n + 113.0), hash(n + 114.0), f.x),
        mix(hash(n + 270.0), hash(n + 271.0), f.x), f.y), f.z);
}

// compute fractal brownian motion for matter and gas
float fbm(vec3 pos, const int numOctaves, const float iterScale, const float detail, const float weight) {
    float mul = weight;
    float add = 1.0 - 0.5 * mul;
    float t = noise(pos) * mul + add;

    for (int i = 1; i < numOctaves; ++i) {
          pos *= iterScale;
          mul = exp2(log2(weight) - float(i) / detail);
          add = 1.0 - 0.5 * mul;
          t *= noise(pos) * mul + add;
    }
      
    return t;
}

// The sky image is equirectangular (2:1), so look it up by direction. That way the
// stars wrap all the way round and the sky stays right from any camera angle.
vec2 skyUv(vec3 dir) {
    return vec2(
        atan(dir.z, dir.x) / TAU + 0.5,
        asin(clamp(dir.y, -1.0, 1.0)) / PI + 0.5
    );
}

// Screen-space derivatives for the sky lookup, taken from the camera ray in main()
// where every pixel runs the same code (derivatives inside the march loop would be
// undefined where neighbouring pixels branch differently). u jumps from 1 back to 0
// at the seam, so use whichever of u or a seam-shifted u changes less; that avoids
// a visible line down the sky.
void skyGradients(vec3 dir, out vec2 dx, out vec2 dy) {
    vec2 uv = skyUv(dir);
    float uShifted = fract(uv.x + 0.5);
    dx = vec2(dFdx(uv.x), dFdx(uv.y));
    dy = vec2(dFdy(uv.x), dFdy(uv.y));
    vec2 dxs = vec2(dFdx(uShifted), dx.y);
    vec2 dys = vec2(dFdy(uShifted), dy.y);
    if (abs(dxs.x) + abs(dys.x) < abs(dx.x) + abs(dy.x)) {
        dx = dxs;
        dy = dys;
    }
}

vec4 sampleSky(vec3 dir, vec2 dx, vec2 dy) {
    return textureGrad(uSpaceTexture, skyUv(dir), dx, dy);
}

vec4 raytrace(vec3 rayDir, vec3 rayPos, vec2 skyDx, vec2 skyDy) {
    // When the camera is zoomed out past ESCAPE_RADIUS, the space in between bends
    // light by a negligible amount, so jump the ray straight to that sphere instead
    // of marching through empty space. Rays that miss the sphere just see the sky.
    // (cross(rayPos, rayDir) is the same anywhere on a straight line, so the
    // angular momentum below is unchanged by the jump.)
    float startDist2 = dot(rayPos, rayPos);
    if (startDist2 > ESCAPE_RADIUS * ESCAPE_RADIUS) {
        float b = dot(rayPos, rayDir);
        float c = startDist2 - ESCAPE_RADIUS * ESCAPE_RADIUS;
        float disc = b * b - c;
        if (b >= 0.0 || disc <= 0.0) {
            return sampleSky(rayDir, skyDx, skyDy);
        }
        rayPos += rayDir * (-b - sqrt(disc));
    }

    vec3 angularMomentum = cross(rayPos, rayDir);
    float h2 = dot(angularMomentum, angularMomentum);

    // Simple stub ray march: advance the ray for MAX_ITERATIONS
    for (int i = 0; i < MAX_ITERATIONS; i++) {
        float dist = length(rayPos - blackholePos);
        // If the ray is inside the black hole, return black
        if (dist < 1.0) {
            return vec4(0, 0, 0, 1);
        }
        // Ray has left the scene: stop marching instead of running all 256 steps.
        if (dist > ESCAPE_RADIUS && dot(rayPos, rayDir) > 0.0) {
            break;
        }
        float stepSize = STEP_SIZE * clamp(dist - outerDiskRadius, 1.0, MAX_STEP_SCALE);
        float dist2 = dist * dist;
        // same as pow(dist, 5.0), without two pow() calls per step
        rayDir += -1.5 * h2 * rayPos / (dist2 * dist2 * dist) * stepSize;
        vec3 steppedRayPos = rayPos + rayDir * stepSize;
        
        
        if (dist > innerDiskRadius && dist < outerDiskRadius && rayPos.y * steppedRayPos.y < STEP_SIZE * STEP_SIZE * STEP_SIZE) {
            // calculate flow of the matter around the black hole
            vec3 shiftVector = 0.6 * cross(normalize(steppedRayPos), vec3(0.0, 1.0, 0.0));
            // calculate velocity as a dot product of the shiftVector and ray direction
            float velocity = dot(rayDir, shiftVector);
            // calculate doppler shift
            float dopplerShift = sqrt((1.0 - velocity) / (1.0 + velocity));

            // compute gravitational shift of the matter and light
            float gravitationalShift = sqrt((1.0 - 2.0 / dist) / (1.0 - 2.0 / length(uCamPos)));

            //  calculate the density of the disk at the ray’s position:
            float diskDensity = 1.0 - length(steppedRayPos / vec3(outerDiskRadius, 1.0, outerDiskRadius));

            // add non-uniformity to accretion disk
            float deltaDiskRadius = outerDiskRadius - innerDiskRadius;
            float diskDist = dist - innerDiskRadius;

            vec3 uvw = vec3(
            (atan(steppedRayPos.z, abs(steppedRayPos.x)) / TAU) - (diskTwist / sqrt(dist)), 
            pow(diskDist / deltaDiskRadius, 2.0) + ((flowRate / TAU) / deltaDiskRadius), 
            steppedRayPos.y * 0.5 + 0.5
            ) / 2.0;

            // using fbm to calculate denisty variation for disk
            float densityVariation = fbm(2.0 * uvw, 5, 2.0, 1.0, 1.0);

            // account for the inner radius of the disk
            diskDensity *= smoothstep(innerDiskRadius, innerDiskRadius + 1.0, dist);
            // set it inversely proportional to distance
            diskDensity *= inversesqrt(dist) * densityVariation; 

            // calculate the optical depth, which scales with the step size
            float opticalDepth = STEP_SIZE * 50.0 * diskDensity; // the disk is always hit at STEP_SIZE

            vec3 baseColor = mix(vec3(1.0, 0.6, 0.3), vec3(1.0, 0.3, 0.0), diskDensity);

            // simple glow that decays with distance from disk and black hole
            float glowFalloff = smoothstep(outerDiskRadius, innerDiskRadius, dist);
            float glowIntensity = diskDensity * glowFalloff * 0.6; // tune this

            vec3 finalColor = baseColor * dopplerShift * gravitationalShift * opticalDepth;
            finalColor += baseColor * glowIntensity; // add soft glow

            // finally determine luminance
            return vec4(finalColor, 1.0);
        }

        // rayPos += rayDir * STEP_SIZE;
        rayPos = steppedRayPos;
    }

    return sampleSky(normalize(rayDir), skyDx, skyDy);
}

void main() {
    vec2 uv = (vUv - 0.5) * 2.0 * vec2(uResolution.x / uResolution.y, 1.0);
    // Three.js cameras look down -Z in their own space.
    vec3 viewDir = normalize(vec3(uv * uTanHalfFov, -1.0));
    vec3 rayDir = normalize(uCamBasis * viewDir) * MIRROR_X;
    vec3 rayPos = uCamPos * MIRROR_X;

    vec2 skyDx, skyDy;
    skyGradients(rayDir, skyDx, skyDy);

    vec4 color = raytrace(rayDir, rayPos, skyDx, skyDy);
    gl_FragColor = color;
}
