// Waterfront in local metres, east/north, walking with land to the left.
// Simplified by hand around floating pontoons and the temporary quay extensions.
// Reference: © OpenStreetMap contributors, ODbL, April 2021 Monaco extract.
// https://www.openstreetmap.org/copyright
export const coast = [
  // The Rock, Digue Rainier III and the cruise berth.
  [-620, -320], [-400, -90], [-210, 20], [-130, 98], [-65, 85], [-10, 41],
  [31, -14], [62, -12], [100, 24], [139, 8], [174, -60], [285, -115],
  [365, -32], [403, -15], [405, 4], [450, 42], [495, 73], [545, 58],
  [590, 104], [620, 147], [630, 194], [662, 237], [665, 313], [762, 429],
  [752, 438], [973, 712], [952, 729], [727, 457], [716, 467], [675, 460],
  [631, 496], [619, 557], [580, 550], [587, 514], [598, 516], [620, 403],
  // Quai Antoine Ier, Rascasse, the swimming pool and the Tabac bend.
  [284, 304], [271, 342], [244, 360], [228, 380], [218, 402], [212, 433],
  [211, 466], [204, 506], [262, 517], [274, 456], [285, 458], [257, 603],
  [246, 601], [257, 541], [197, 529], [182, 604], [175, 613], [164, 617],
  [155, 617], [155, 657], [160, 686], [170, 717], [185, 744],
  // Quai des États-Unis, Yacht Club and the inner breakwater.
  [396, 774], [411, 766], [458, 773], [457, 785], [544, 797], [567, 674],
  [555, 671], [563, 636], [602, 643], [574, 792], [735, 837], [789, 703],
  [811, 713], [757, 847], [777, 870], [812, 921], [797, 955], [830, 1002],
  // Fairmont, Portier and the distant coast.
  [840, 1053], [856, 1088], [869, 1145], [883, 1116], [920, 1118],
  [945, 1093], [1035, 1107], [1148, 1215], [1160, 1338], [1330, 1510],
  [1450, 1730], [1690, 1910], [1990, 2290],
];

// Floating fingers, separate from the shoreline. Their centre lines also
// define the direction and offset of each row of Mediterranean moorings.
export const pontoons = {
  albert: [216, 532, 194, 648, 3],
  tribuneN: [251, 601, 239, 675, 3],
  barge: [297, 463, 269, 600, 3.5],
  walkway: [263, 525, 284, 529, 3],
  tribuneP: [220, 509, 231, 446, 3],
  antoine1: [301, 308, 284, 378, 3],
  antoine2: [331, 316, 311, 395, 3],
  ferry: [367, 328, 344, 404, 7],
  landing: [323, 398, 366, 411, 9],
  antoine3: [426, 345, 392, 480, 3],
  antoine4: [475, 359, 449, 459, 3],
  antoine5: [521, 372, 507, 430, 3],
  antoine6: [590, 392, 581, 423, 3],
  launch: [614, 437, 580, 429, 3],
  southernMole: [585, 531, 535, 520, 3],
  northernMole: [557, 655, 502, 643, 3],
  chicane: [457, 775, 465, 707, 6],
};
