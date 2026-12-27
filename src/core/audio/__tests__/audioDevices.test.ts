import { describe, expect, it } from 'vitest';
import {
  buildAudioDeviceSnapshot,
  decideDeviceChangePlan,
  diffAudioDeviceSnapshots,
  type AudioDeviceSnapshot,
  type DeviceChangeDecisionState,
} from '../audioDevices';

function makeBaseState(nextSnapshot: AudioDeviceSnapshot): DeviceChangeDecisionState {
  return {
    micActive: true,
    selectedInputId: '',
    selectedOutputId: '',
    autoSwitchNewMic: true,
    autoStartMicOnPlug: true,
    lockMicDevice: false,
    micPermission: 'granted',
    hasUserGesture: true,
    nextSnapshot,
  };
}

describe('audioDevices 快照与差异检测', () => {
  it('剥离 default / communications 虚拟别名并清洗默认标签', () => {
    const snap = buildAudioDeviceSnapshot([
      { deviceId: 'default', groupId: 'g1', kind: 'audioinput', label: '默认 - 内置麦克风' },
      { deviceId: 'communications', groupId: 'g1', kind: 'audioinput', label: '通信 - 内置麦克风' },
      { deviceId: 'mic-1', groupId: 'g1', kind: 'audioinput', label: '内置麦克风' },
      { deviceId: 'default', groupId: 'g2', kind: 'audiooutput', label: 'Default - Speakers' },
      { deviceId: 'spk-1', groupId: 'g2', kind: 'audiooutput', label: 'Speakers' },
    ]);

    expect(snap.rawInputCount).toBe(3);
    expect(snap.inputs).toHaveLength(1);
    expect(snap.inputs[0].deviceId).toBe('mic-1');
    expect(snap.defaultInputLabel).toBe('内置麦克风');

    expect(snap.rawOutputCount).toBe(2);
    expect(snap.outputs).toHaveLength(1);
    expect(snap.defaultOutputLabel).toBe('Speakers');
  });

  it('首次授权解锁 deviceId 时不误报为新插入设备', () => {
    const prePerm = buildAudioDeviceSnapshot([
      { deviceId: '', groupId: '', kind: 'audioinput', label: '' },
      { deviceId: '', groupId: '', kind: 'audiooutput', label: '' },
    ]);
    const postPerm = buildAudioDeviceSnapshot([
      { deviceId: 'mic-1', groupId: 'g1', kind: 'audioinput', label: '内置麦克风' },
      { deviceId: 'spk-1', groupId: 'g2', kind: 'audiooutput', label: '扬声器' },
    ]);

    const diff = diffAudioDeviceSnapshots(prePerm, postPerm);
    expect(diff.isPermissionUnlock).toBe(true);
    expect(diff.addedInputs).toHaveLength(0);
    expect(diff.addedOutputs).toHaveLength(0);
    expect(diff.ungrantedInputAdded).toBe(false);
  });
});

describe('decideDeviceChangePlan 热插拔策略状态机', () => {
  const baseSnap = buildAudioDeviceSnapshot([
    { deviceId: 'default', groupId: 'g1', kind: 'audioinput', label: '默认 - 内置麦克风' },
    { deviceId: 'mic-1', groupId: 'g1', kind: 'audioinput', label: '内置麦克风' },
    { deviceId: 'default', groupId: 'g2', kind: 'audiooutput', label: '默认 - 扬声器' },
    { deviceId: 'spk-1', groupId: 'g2', kind: 'audiooutput', label: '扬声器' },
  ]);

  const headsetSnap = buildAudioDeviceSnapshot([
    { deviceId: 'default', groupId: 'g1', kind: 'audioinput', label: '默认 - 内置麦克风' },
    { deviceId: 'mic-1', groupId: 'g1', kind: 'audioinput', label: '内置麦克风' },
    { deviceId: 'usb-mic', groupId: 'g3', kind: 'audioinput', label: 'USB Headset Mic' },
    { deviceId: 'default', groupId: 'g2', kind: 'audiooutput', label: '默认 - 扬声器' },
    { deviceId: 'spk-1', groupId: 'g2', kind: 'audiooutput', label: '扬声器' },
    { deviceId: 'usb-out', groupId: 'g3', kind: 'audiooutput', label: 'USB Headset Output' },
  ]);

  it('收音进行中插入 USB/Type-C 耳机麦时自动热切换', () => {
    const diff = diffAudioDeviceSnapshots(baseSnap, headsetSnap);
    const plan = decideDeviceChangePlan(diff, makeBaseState(headsetSnap));
    expect(plan.inputAction).toBe('restart');
    expect(plan.nextInputId).toBe('usb-mic');
    expect(plan.notice?.tone).toBe('success');
    expect(plan.notice?.message).toContain('USB Headset Mic');
  });

  it('空闲状态插入新耳机麦：已授权且有手势时自动开麦', () => {
    const diff = diffAudioDeviceSnapshots(baseSnap, headsetSnap);
    const plan = decideDeviceChangePlan(diff, {
      ...makeBaseState(headsetSnap),
      micActive: false,
      micPermission: 'granted',
      hasUserGesture: true,
    });
    expect(plan.inputAction).toBe('start');
    expect(plan.nextInputId).toBe('usb-mic');
  });

  it('空闲状态插入新耳机麦：未授权或无手势时弹出一键开启提示条', () => {
    const diff = diffAudioDeviceSnapshots(baseSnap, headsetSnap);
    const planPrompt = decideDeviceChangePlan(diff, {
      ...makeBaseState(headsetSnap),
      micActive: false,
      micPermission: 'prompt',
      hasUserGesture: true,
    });
    expect(planPrompt.inputAction).toBe('prompt-start');
    expect(planPrompt.notice?.actionLabel).toBe('一键开启收音');
    expect(planPrompt.notice?.actionDeviceId).toBe('usb-mic');

    const planNoGesture = decideDeviceChangePlan(diff, {
      ...makeBaseState(headsetSnap),
      micActive: false,
      micPermission: 'granted',
      hasUserGesture: false,
    });
    expect(planNoGesture.inputAction).toBe('prompt-start');
  });

  it('关闭 autoStartMicOnPlug 时空闲插麦仅提示不开麦', () => {
    const diff = diffAudioDeviceSnapshots(baseSnap, headsetSnap);
    const plan = decideDeviceChangePlan(diff, {
      ...makeBaseState(headsetSnap),
      micActive: false,
      autoStartMicOnPlug: false,
    });
    expect(plan.inputAction).toBe('none');
    expect(plan.notice?.message).toContain('自动开麦已关闭');
  });

  it('开启 lockMicDevice 时插入新耳机麦不抢占当前桌面麦/声卡', () => {
    const diff = diffAudioDeviceSnapshots(baseSnap, headsetSnap);
    const plan = decideDeviceChangePlan(diff, {
      ...makeBaseState(headsetSnap),
      selectedInputId: 'mic-1',
      lockMicDevice: true,
    });
    expect(plan.inputAction).toBe('none');
    expect(plan.nextInputId).toBe('mic-1');
    expect(plan.notice?.message).toContain('已锁定');
  });

  it('纯听音耳机或 3.5mm 合并端点仅输出变化时提示且不中断收音', () => {
    const outOnlySnap = buildAudioDeviceSnapshot([
      { deviceId: 'default', groupId: 'g1', kind: 'audioinput', label: '默认 - 内置麦克风' },
      { deviceId: 'mic-1', groupId: 'g1', kind: 'audioinput', label: '内置麦克风' },
      { deviceId: 'default', groupId: 'g2', kind: 'audiooutput', label: '默认 - 扬声器' },
      { deviceId: 'spk-1', groupId: 'g2', kind: 'audiooutput', label: '扬声器' },
      { deviceId: 'hp-out', groupId: 'g4', kind: 'audiooutput', label: '3.5mm Headphones' },
    ]);
    const diff = diffAudioDeviceSnapshots(baseSnap, outOnlySnap);
    const plan = decideDeviceChangePlan(diff, makeBaseState(outOnlySnap));
    expect(plan.inputAction).toBe('none');
    expect(plan.notice?.message).toContain('3.5mm');
  });

  it('收音中拔出耳机麦：仍有默认麦时自动回落，无麦时安全暂停', () => {
    const unplugDiff = diffAudioDeviceSnapshots(headsetSnap, baseSnap);
    const fallbackPlan = decideDeviceChangePlan(unplugDiff, {
      ...makeBaseState(baseSnap),
      selectedInputId: 'usb-mic',
      micActive: true,
    });
    expect(fallbackPlan.nextInputId).toBe('');
    expect(fallbackPlan.inputAction).toBe('restart');
    expect(fallbackPlan.notice?.tone).toBe('warning');

    const emptySnap = buildAudioDeviceSnapshot([
      { deviceId: 'spk-1', groupId: 'g2', kind: 'audiooutput', label: '扬声器' },
    ]);
    const noMicDiff = diffAudioDeviceSnapshots(headsetSnap, emptySnap);
    const stopPlan = decideDeviceChangePlan(noMicDiff, {
      ...makeBaseState(emptySnap),
      selectedInputId: 'usb-mic',
      micActive: true,
    });
    expect(stopPlan.inputAction).toBe('stop');
    expect(stopPlan.notice?.tone).toBe('warning');
  });

  it('系统默认麦克风变更且当前处于默认模式时自动热重启', () => {
    const changedDefaultSnap = buildAudioDeviceSnapshot([
      { deviceId: 'default', groupId: 'g3', kind: 'audioinput', label: '默认 - 外接耳麦' },
      { deviceId: 'mic-1', groupId: 'g1', kind: 'audioinput', label: '内置麦克风' },
    ]);
    const diff = diffAudioDeviceSnapshots(baseSnap, changedDefaultSnap);
    const plan = decideDeviceChangePlan(diff, {
      ...makeBaseState(changedDefaultSnap),
      selectedInputId: '',
      micActive: true,
    });
    expect(plan.inputAction).toBe('restart');
    expect(plan.notice?.message).toContain('外接耳麦');
  });

  it('原指定的播放输出设备拔出时自动回落默认外放', () => {
    const diff = diffAudioDeviceSnapshots(headsetSnap, baseSnap);
    const plan = decideDeviceChangePlan(diff, {
      ...makeBaseState(baseSnap),
      selectedInputId: 'mic-1',
      selectedOutputId: 'usb-out',
      micActive: true,
    });
    expect(plan.outputChanged).toBe(true);
    expect(plan.nextOutputId).toBe('');
    expect(plan.notice?.message).toContain('默认外放');
  });
});
