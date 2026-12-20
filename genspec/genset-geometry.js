/* Illustrative open-set diesel generator. Coordinates are in model units.
   The crankshaft and alternator share the X axis, with the radiator at -X. */
function buildGenset(api) {
  const { box, tube, path, sphere } = api;
  const colors = {
    skid: '#24467a', flange: '#375f94', foot: '#20314a',
    cast: '#4f7181', side: '#607f8b', head: '#768f99', lid: '#9aafb2',
    iron: '#40565e', zinc: '#b5c1bf', alloy: '#9baaaf', bright: '#d2d9d6',
    rubber: '#272f33', dark: '#354147', steel: '#59666a', radiator: '#3b474b',
    fins: '#475458', grille: '#6a7679', copper: '#aa9070', paper: '#bdab8b',
    alternator: '#8b9ea1', cabinet: '#b9c5c3', screen: '#77aeba', amber: '#e8a448'
  };
  const tau = Math.PI * 2;
  const bothSides = [-1, 1];
  const ring = (x, y, z, radius, wireRadius, color, segments = 36) => {
    const points = [];
    for (let i = 0; i <= segments; i++) {
      const theta = tau * i / segments;
      points.push([x, y + Math.cos(theta) * radius, z + Math.sin(theta) * radius]);
    }
    path(points, wireRadius, color, 7);
  };
  const axial = (left, right, y, z, radius, color, sides = 36, endRadius = radius) =>
    tube([left, y, z], [right, y, z], radius, color, sides, endRadius);
  const vertical = (x, bottom, top, z, radius, color, sides = 24, endRadius = radius) =>
    tube([x, bottom, z], [x, top, z], radius, color, sides, endRadius);
  const boltX = (x, y, z, size = .025) =>
    axial(x - .009, x + .009, y, z, size, colors.zinc, 6);
  const boltZ = (x, y, z, outward, size = .022) =>
    tube([x, y, z], [x, y, z + outward * .019], size, colors.zinc, 6);

  // Fabricated channel rails, with open webs, downturned flanges and crossmembers.
  for (const side of bothSides) {
    const z = side * .84;
    box([0, .145, z], [7.00, .225, .085], colors.skid);
    box([0, .045, z - side * .041], [7.04, .045, .195], colors.foot);
    box([0, .273, z - side * .043], [7.08, .057, .218], colors.flange);
    for (const x of [-3.25, -2.32, -1.58, -.16, 1.12, 2.60, 3.29]) {
      box([x, .154, z - side * .092], [.045, .202, .135], colors.flange);
      boltZ(x, .19, z + side * .043, side, .024);
    }
    for (const x of [-2.72, 2.62]) {
      box([x, .03, z], [.39, .054, .29], colors.foot);
    }
  }
  for (const x of [-3.38, -2.55, -1.58, -.14, .86, 1.52, 2.7, 3.36]) {
    box([x, .175, 0], [.105, .165, 1.66], colors.skid);
  }
  box([-3.02, .302, 0], [.86, .055, 2.02], colors.flange);

  // Heat exchanger, separate headers, side plates, fin pack and suction fan.
  const radX = -3.075, shaftY = 1.45;
  box([radX, 1.50, 0], [.325, 2.175, 1.93], colors.dark);
  for (const x of [radX - .172, radX + .172]) {
    box([x, 1.49, 0], [.018, 2.05, 1.86], '#303b3e');
    for (let i = 0; i < 47; i++) {
      const y = .49 + i * .043;
      box([x, y, 0], [.026, .012, 1.85], i % 5 ? colors.fins : colors.steel);
    }
    for (const z of [-.91, -.46, 0, .46, .91]) {
      box([x + (x < radX ? -.017 : .017), 1.49, z], [.031, 2.04, .022], colors.radiator);
    }
  }
  for (const sign of bothSides) {
    const z = sign * 1.005;
    box([radX, 1.50, z], [.49, 2.31, .077], colors.radiator);
    box([radX + .206, 1.51, z + sign * .043], [.035, 2.32, .02], colors.steel);
    box([radX - .205, 1.51, z + sign * .043], [.035, 2.32, .02], colors.steel);
    for (const y of [.48, 1.0, 1.50, 2.02, 2.55]) {
      boltZ(radX + .105, y, z + sign * .047, sign);
      boltZ(radX - .105, y, z + sign * .047, sign);
    }
    path([[-2.97, 2.33, sign * .95], [-2.14, .34, sign * .86]], .029, colors.steel, 6);
  }
  box([radX, 2.611, 0], [.47, .115, 2.10], colors.radiator);
  box([radX, .397, 0], [.465, .13, 2.10], colors.radiator);
  vertical(-3.09, 2.66, 2.70, -.55, .074, colors.zinc, 10);
  for (const y of [.41, 2.60]) {
    for (const z of [-.91, -.49, 0, .49, .91]) boltX(-3.317, y, z);
  }
  axial(-2.85, -2.26, shaftY, 0, .20, colors.rubber);
  // Flared fan blades sit in the shroud and taper towards the hub.
  for (let blade = 0; blade < 9; blade++) {
    const angle = tau * blade / 9;
    const fanPoint = (r, a) => [-2.716, shaftY + r * Math.cos(a), r * Math.sin(a)];
    const root = fanPoint(.18, angle);
    const mid = fanPoint(.49, angle + .11);
    const tip = fanPoint(.775, angle + .25);
    tube(root, mid, .047, colors.steel, 7, .096);
    tube(mid, tip, .096, colors.steel, 7, .053);
  }
  axial(-2.80, -2.605, shaftY, 0, .18, colors.iron, 28);
  for (const radius of [.30, .47, .64, .80, .86]) {
    ring(-2.58, shaftY, 0, radius, radius === .86 ? .035 : .011, colors.grille);
  }
  for (let i = 0; i < 8; i++) {
    const angle = tau * i / 8;
    tube([-2.576, shaftY + .16 * Math.cos(angle), .16 * Math.sin(angle)],
      [-2.576, shaftY + .85 * Math.cos(angle), .85 * Math.sin(angle)], .012, colors.grille, 6);
  }

  // Sump, crankcase, front timing case, resilient mounts and V cylinder banks.
  box([-.495, .66, 0], [2.87, .36, .80], colors.iron);
  box([-.49, .795, 0], [2.97, .095, .98], colors.head);
  box([-.49, 1.015, 0], [2.99, .44, 1.01], colors.cast);
  axial(-2.135, -1.91, 1.10, 0, .58, colors.iron, 28);
  axial(-2.24, -2.09, 1.10, 0, .35, colors.cast, 24);
  axial(-2.35, -2.22, 1.10, 0, .27, colors.rubber);
  for (const side of bothSides) {
    for (const x of [-1.56, .59, 1.53, 2.71]) {
      box([x, .320, side * .66], [.29, .052, .50], colors.flange);
      vertical(x, .343, .459, side * .66, .100, colors.rubber, 16);
      box([x, .467, side * .60], [.22, .045, .40], colors.zinc);
      box([x, .564, side * .53], [.17, .20, .18], colors.iron);
      for (const dx of [-.095, .095]) {
        vertical(x + dx, .347, .361, side * .82, .025, colors.zinc, 6);
      }
    }
    const bankAngle = side * .47;
    box([-.495, 1.28, side * .36], [2.97, .57, .48], colors.side, [bankAngle, 0, 0]);
    // Individual cylinder heads, rocker covers and access plates.
    for (let i = 0; i < 8; i++) {
      const x = -1.73 + i * .352;
      box([x, 1.52, side * .493], [.321, .26, .406], colors.head, [bankAngle, 0, 0]);
      box([x, 1.652, side * .566], [.328, .045, .411], colors.iron, [bankAngle, 0, 0]);
      box([x, 1.707, side * .595], [.31, .104, .39], colors.lid, [bankAngle, 0, 0]);
      box([x, 1.759, side * .622], [.264, .045, .306], colors.lid, [bankAngle, 0, 0]);
      box([x, 1.018, side * .513], [.276, .255, .035], colors.side);
      for (const dx of [-.098, .098]) {
        boltZ(x + dx, 1.086, side * .532, side, .020);
      }
      path([[x - .055, 1.40, side * .63], [x - .055, 1.358, side * .76],
        [x + .02, 1.355, side * .801], [x + .087, 1.406, side * .801]],
        .049, colors.iron, 12);
      path([[x + .10, 1.219, side * .540], [x + .104, 1.31, side * .617],
        [x + .087, 1.389, side * .664]], .012, colors.zinc, 7);
    }
    axial(-1.81, .865, 1.428, side * .794, .079, colors.steel, 20);
    for (const x of [-1.47, -.51, .46]) {
      axial(x, x + .043, 1.428, side * .794, .093, colors.alloy, 16);
    }
    axial(-1.87, .938, 1.236, side * .56, .022, colors.alloy, 12);
  }
  // Charge air log, filter canisters and their pipe elbows.
  axial(-1.90, .97, 1.763, 0, .130, colors.iron, 24);
  for (const x of [-1.41, -.46, .491]) {
    for (const sign of bothSides) {
      path([[x, 1.77, 0], [x, 1.79, sign * .153], [x + .07, 1.736, sign * .31],
        [x + .08, 1.60, sign * .40]], .084, colors.cast, 16);
    }
    vertical(x, 1.76, 1.96, .043, .092, colors.iron, 20);
    vertical(x, 1.936, 2.03, .043, .095, colors.alloy, 24, .167);
    vertical(x, 2.016, 2.322, .043, .168, colors.paper, 32);
    // Pleated filter media and rolled cap edges.
    for (let pleat = 0; pleat < 22; pleat++) {
      const a = tau * pleat / 22;
      vertical(x + .167 * Math.cos(a), 2.044, 2.299,
        .043 + .167 * Math.sin(a), .0072, colors.copper, 5);
    }
    vertical(x, 2.002, 2.043, .043, .179, colors.zinc, 28);
    vertical(x, 2.295, 2.335, .043, .180, colors.zinc, 28);
    vertical(x, 2.331, 2.349, .043, .128, colors.alloy, 24);
    vertical(x, 2.346, 2.368, .043, .031, colors.iron, 6);
  }
  // Turbo compressor, coolant headers and paired high-level return hoses.
  for (const side of bothSides) {
    const z = side * .617;
    sphere([-1.888, 1.63, z], [.169, .183, .150], colors.iron);
    axial(-2.16, -1.93, 1.63, z, .128, colors.alloy, 24, .158);
    axial(-2.21, -2.14, 1.63, z, .131, colors.rubber, 22);
    path([[-1.88, 1.63, z], [-1.95, 1.80, z], [-1.97, 1.88, z * .75],
      [-1.97, 1.88, z * .27], [-1.90, 1.77, 0]], .073, colors.alloy, 15);
    const highY = side > 0 ? 2.43 : 2.53;
    path([[-2.91, highY, side * .64], [-2.735, highY, side * .64],
      [-2.48, highY - .017, side * .64], [-2.37, highY - .046, side * .62],
      [-2.295, highY - .132, side * .60], [-2.265, highY - .248, side * .59],
      [-2.265, 1.84, side * .57], [-2.207, 1.74, side * .53],
      [-2.094, 1.715, side * .46]], .058, colors.rubber, 18);
    axial(-2.727, -2.699, highY - .002, side * .64, .064, colors.zinc, 16);
    axial(-2.533, -2.502, highY - .013, side * .64, .064, colors.zinc, 16);
    vertical(-2.265, 1.913, 1.942, side * .571, .063, colors.zinc, 14);
  }
  for (const x of [-1.454, -1.213]) {
    vertical(x, .586, .922, .660, .082, '#b9babb', 20);
    vertical(x, .91, .967, .660, .092, colors.iron, 18);
  }
  box([-1.34, .963, .607], [.46, .078, .197], colors.cast);
  path([[-1.36, .98, .667], [-1.40, 1.061, .692], [-1.735, 1.091, .693],
    [-1.826, 1.198, .594]], .022, colors.rubber, 8);

  // Flywheel housing, bell adapter, cast alternator body and end cover.
  const axisY = 1.09;
  axial(.915, 1.111, axisY, 0, .551, colors.iron, 40);
  axial(1.103, 1.207, axisY, 0, .588, colors.alloy, 40);
  axial(1.196, 1.359, axisY, 0, .583, colors.alternator, 40, .641);
  axial(1.34, 2.788, axisY, 0, .646, colors.alternator, 48);
  axial(2.778, 2.876, axisY, 0, .65, colors.alloy, 44, .609);
  axial(2.867, 3.252, axisY, 0, .610, colors.steel, 44);
  axial(3.232, 3.282, axisY, 0, .616, colors.alternator, 44);
  axial(3.270, 3.303, axisY, 0, .547, colors.iron, 44);
  for (const x of [1.212, 1.402, 2.728]) {
    axial(x - .027, x + .027, axisY, 0, x < 1.30 ? .616 : .658, colors.alloy, 44);
  }
  for (let i = 0; i < 26; i++) {
    const a = i * tau / 26;
    const point = r => [axisY + r * Math.cos(a), r * Math.sin(a)];
    const [y, z] = point(.61);
    axial(2.906, 3.216, y, z, .018, colors.zinc, 7);
    const [farY, farZ] = point(.500);
    const [nearY, nearZ] = point(.266);
    tube([3.296, nearY, nearZ], [3.296, farY, farZ], .012, colors.grille, 6);
    if (i % 2 === 0) {
      const [bodyY, bodyZ] = point(.645);
      axial(1.455, 2.65, bodyY, bodyZ, .016, colors.alloy, 8);
    }
  }
  for (const r of [.285, .365, .447, .522]) ring(3.308, axisY, 0, r, .011, colors.grille);
  axial(3.302, 3.340, axisY, 0, .261, colors.alternator, 36);
  axial(3.338, 3.352, axisY, 0, .111, colors.alloy, 28);

  // Main terminal box, cover seams and fasteners.
  box([2.144, 1.692, 0], [1.13, .092, .79], colors.iron);
  box([2.144, 1.954, -.006], [1.115, .486, .795], colors.cabinet);
  box([2.144, 2.208, -.006], [1.147, .043, .821], colors.zinc);
  box([2.144, 1.944, .401], [1.035, .393, .022], colors.alternator);
  box([2.144, 1.946, .419], [1.003, .362, .021], colors.cabinet);
  for (const x of [1.698, 2.59]) {
    for (const y of [1.811, 2.081]) boltZ(x, y, .429, 1, .016);
  }
  box([2.353, 2.012, .435], [.241, .065, .010], colors.iron);
  box([2.389, 2.016, .444], [.091, .012, .008], colors.zinc);
  box([2.327, 1.996, .444], [.160, .009, .008], colors.alloy);
  for (const x of [1.79, 1.95, 2.11]) {
    vertical(x, 1.649, 1.73, -.299, .061, colors.rubber, 10);
  }
  // Insulated cable runs, connection glands and part of the instrumentation loom.
  for (let i = 0; i < 3; i++) {
    const x = 2.27 + i * .121;
    tube([x, 1.905, -.383], [x, 1.905, -.453], .046, colors.dark, 8);
    path([[x, 1.905, -.451], [x, 1.859, -.535], [x, 1.749, -.576],
      [x + .071, 1.52, -.60], [x + .216, 1.462, -.608]],
      .029, colors.rubber, 10);
  }
  // Local controller at the coupling end. The panel sits clear of the rotating shaft.
  box([1.082, .521, .739], [.37, .427, .124], colors.dark);
  box([1.082, 1.271, .765], [.494, 1.176, .251], colors.iron);
  box([1.082, 1.267, .904], [.466, 1.137, .032], '#434d50');
  box([1.082, 1.528, .927], [.324, .236, .025], colors.zinc);
  box([1.082, 1.528, .946], [.294, .202, .019], '#29393d');
  box([1.041, 1.551, .959], [.156, .086, .009], colors.screen);
  box([1.038, 1.546, .965], [.102, .009, .005], '#45636b');
  for (const y of [1.506, 1.557, 1.607]) {
    box([1.184, y, .958], [.025, .020, .009], colors.lid);
  }
  tube([1.187, 1.242, .917], [1.187, 1.242, .947], .040, '#c47d46', 16);
  tube([1.187, 1.242, .941], [1.187, 1.242, .963], .027, '#b34736', 16);
  box([1.035, 1.119, .926], [.11, .035, .012], colors.zinc);
  for (const x of [.886, 1.279]) {
    for (const y of [.777, 1.776]) boltZ(x, y, .922, 1, .012);
  }
  path([[.998, .738, .740], [.959, .61, .742], [.817, .526, .643],
    [.49, .536, .57], [.36, .723, .526]], .034, colors.rubber, 10);
}
