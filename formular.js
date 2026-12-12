const FORM_SERVER_URL = "https://37.60.241.137:2584";

function getActiveShiftForForm() {
  try {
    return JSON.parse(
      sessionStorage.getItem("zzs_active_shift") ||
      localStorage.getItem("zzs_active_shift") ||
      "null"
    );
  } catch (e) {
    return null;
  }
}

function autofillCrewFields(mapping = {}) {
  const shift = getActiveShiftForForm();
  if (!shift || !shift.active) return shift;

  const setVal = (id, val) => {
    const el = document.getElementById(id);
    if (el && val && !el.value) {
      el.value = val;
    }
  };

  if (mapping.vehicle) setVal(mapping.vehicle, shift.vehicle);
  if (mapping.type) setVal(mapping.type, shift.type);
  if (mapping.base) setVal(mapping.base, shift.base);
  if (mapping.paramedic) setVal(mapping.paramedic, shift.paramedic);
  if (mapping.driver) setVal(mapping.driver, shift.driver);
  if (mapping.physician) setVal(mapping.physician, shift.physician);

  return shift;
}