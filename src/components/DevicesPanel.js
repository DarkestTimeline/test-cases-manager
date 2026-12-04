import Card from "./Card";
import DeviceIcon from "./DeviceIcon";
import { deviceSummary, deviceTypeLabel } from "@/lib/deviceFormat";

// Read-only list of the devices a run was started with (a copy taken when the
// run started). `editor` is an optional "Edit" control, given only to the
// tester who started the run. Runs from before devices existed have none
// recorded: they show no card, unless there is an editor to add some.
export default function DevicesPanel({ devices, editor = null }) {
  const recorded = Array.isArray(devices);
  if (!recorded && !editor) return null;

  return (
    <Card className="space-y-3">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-semibold text-slate-700">Devices</h3>
          <p className="text-xs text-slate-500">
            {recorded ? "Used in this run" : "Not recorded"}
          </p>
        </div>
        {editor}
      </div>

      {!recorded ? (
        <p className="text-sm text-slate-500">
          No devices recorded for this run.
        </p>
      ) : devices.length === 0 ? (
        <p className="text-sm text-slate-500">
          No devices were selected for this run.
        </p>
      ) : (
        // Capped height: a long device list must not push the run controls
        // out of reach in the side panel.
        <ul className="max-h-56 space-y-3 overflow-y-auto">
          {devices.map((device, index) => (
            <li key={`${device.name}-${index}`} className="flex items-start gap-3">
              <DeviceIcon type={device.device_type} size="sm" />
              <div className="min-w-0">
                <p className="text-sm font-semibold text-slate-800">
                  {device.name}{" "}
                  <span className="text-xs font-normal text-slate-500">
                    {deviceTypeLabel(device.device_type)}
                  </span>
                </p>
                {deviceSummary(device) && (
                  <p className="break-words text-xs leading-relaxed text-slate-500">
                    {deviceSummary(device)}
                  </p>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
