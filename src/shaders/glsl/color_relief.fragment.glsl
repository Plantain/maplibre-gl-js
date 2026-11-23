#ifdef GL_ES
precision highp float;
#endif

uniform sampler2D u_image;
uniform vec4 u_unpack;
uniform vec2 u_dimension;
uniform int u_manual_linear;
uniform sampler2D u_elevation_stops;
uniform sampler2D u_color_stops;
uniform int u_color_ramp_size;
uniform float u_opacity;

in vec2 v_pos;

float getElevation(vec2 coord) {
    // Convert encoded elevation value to meters
    vec4 sampleValue = texture(u_image, coord);
    if (u_manual_linear == 1) {
        vec2 pos = coord * u_dimension - 0.5;
        ivec2 lo = ivec2(floor(pos));
        ivec2 hi = ivec2(u_dimension) - 1;
        vec2 t = fract(pos);
        sampleValue = mix(
            mix(texelFetch(u_image, clamp(lo, ivec2(0), hi), 0), texelFetch(u_image, clamp(lo + ivec2(1, 0), ivec2(0), hi), 0), t.x),
            mix(texelFetch(u_image, clamp(lo + ivec2(0, 1), ivec2(0), hi), 0), texelFetch(u_image, clamp(lo + ivec2(1), ivec2(0), hi), 0), t.x), t.y);
    }
    vec4 data = sampleValue * 255.0;
    data.a = -1.0;
    return dot(data, u_unpack);
}

float getElevationStop(int stop) {
    return texelFetch(u_elevation_stops, ivec2(stop, 0), 0).r;
}

void main() {
    float el = getElevation(v_pos);

    // Binary search
    int r = (u_color_ramp_size - 1);
    int l = 0;
    float el_l = getElevationStop(l);
    float el_r = getElevationStop(r);
    while(r - l > 1)
    {
        int m = (r + l) / 2;
        float el_m = getElevationStop(m);
        if(el < el_m)
        {
            r = m;
            el_r = el_m;
        }
        else
        {
            l = m;
            el_l = el_m;
        }
    }

    float x = (float(l) + (el - el_l) / (el_r - el_l) + 0.5)/float(u_color_ramp_size);
    fragColor = u_opacity*texture(u_color_stops, vec2(x, 0));

#ifdef OVERDRAW_INSPECTOR
    fragColor = vec4(1.0);
#endif
}
