const normalize = value => String(value ?? '').trim().toLowerCase().replace(/\s+/g, ' ');

export const ROLANDO_LABELS = {
  down: 'Rolando is out of service (he has a boo-boo)',
  maintenance: 'Rolando is being worked on',
  workshop: 'Rolando is in a workshop',
  staff: 'Rolando is being used by staff',
};

// These are printer-wide markers in the existing Status column, not print jobs.
export function rolandoMarker(value, mapping = {}) {
  const status = normalize(value);
  const markers = [
    ['down', mapping.downValue || 'Printer Down'],
    ['down', 'Rolando is out of service'],
    ['maintenance', mapping.maintenanceValue || 'Being worked on'],
    ['workshop', mapping.workshopValue || 'Workshop'],
    ['staff', mapping.staffValue || 'Being used by staff'],
    ['available', mapping.availableValue || 'Available'],
  ];
  return markers.find(([, label]) => status === normalize(label))?.[0] || null;
}

export function rolandoStatus(values, mapping = {}) {
  const index = values[0]?.findIndex(value => normalize(value) === normalize(mapping.status || 'Status'));
  if (index == null || index < 0) return 'available';
  const operating = [mapping.servingValue || 'Printing', mapping.readyValue || 'Ready', 'Completed'].map(normalize);
  // Waiting rows never clear a reservation or outage; a later operational row does.
  for (let row = values.length - 1; row > 0; row--) {
    const status = values[row][index];
    const marker = rolandoMarker(status, mapping);
    if (marker) return marker;
    if (operating.includes(normalize(status))) return 'available';
  }
  return 'available';
}
