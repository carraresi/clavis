import { useEffect, useMemo, useRef, type ReactNode } from 'react'
import { AccessibilityInfo, Animated, Pressable, StyleSheet, Text, View } from 'react-native'
import Svg, { Path } from 'react-native-svg'
import qrcode from 'qrcode-generator'
import { Icon, type SymbolName } from './art'
import { usePalette } from './shared'

export function QR ({ payload }: { payload: string }) {
  const { size, path } = useMemo(() => {
    const code = qrcode(0, 'M')
    code.addData(payload)
    code.make()
    const n = code.getModuleCount()
    let path = ''
    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++) {
        if (code.isDark(y, x)) path += 'M' + (x + 4) + ' ' + (y + 4) + 'h1v1h-1z'
      }
    }
    return { path, size: n + 8 }
  }, [payload])
  return <View accessible accessibilityLabel={payload} style={{ alignSelf: 'center', backgroundColor: '#fff', borderRadius: 12, overflow: 'hidden' }}>
    <Svg width={size * 4} height={size * 4} viewBox={'0 0 ' + size + ' ' + size}>
      <Path fill="#103e32" d={path} />
    </Svg>
  </View>
}

export function Success () {
  const scale = useRef(new Animated.Value(1)).current
  useEffect(() => {
    let mounted = true
    AccessibilityInfo.isReduceMotionEnabled().then(reduced => {
      if (reduced || !mounted) return
      scale.setValue(0.78)
      Animated.spring(scale, { toValue: 1, friction: 5, tension: 90, useNativeDriver: false }).start()
    }).catch(() => {})
    return () => { mounted = false; scale.stopAnimation() }
  }, [scale])
  return <Animated.View style={[s.badge, { transform: [{ scale }] }]}>
    <Icon name="check" color="#103e32" size={39}/>
  </Animated.View>
}

export function Line ({ label, value }: { label: string, value: string }) {
  const c = usePalette()
  return <View style={[s.line, { borderBottomColor: c.line }]}>
    <Text style={{ color: c.sub, flexShrink: 1, fontSize: 15 }}>{label}</Text>
    <Text style={{ color: c.ink, flexShrink: 1, fontSize: 15, fontWeight: '600', textAlign: 'right' }}>{value}</Text>
  </View>
}

export function Title ({ children }: { children: ReactNode }) {
  const c = usePalette()
  return <Text style={{ color: c.ink, fontSize: 17, fontWeight: '700', letterSpacing: -0.35 }}>{children}</Text>
}
export function Hint ({ children, alert = false }: { children: ReactNode, alert?: boolean }) {
  const c = usePalette()
  return <Text accessibilityLiveRegion="polite" style={{ color: alert ? (c.surface === '#fffefa' ? '#963c12' : '#ffc693') : c.sub,
    fontSize: 14, lineHeight: 20 }}>{children}</Text>
}
export function Panel ({ children }: { children: ReactNode }) {
  const c = usePalette()
  return <View style={{ padding: 16, gap: 10, borderRadius: 18, backgroundColor: c.soft }}>{children}</View>
}
export function Note ({ icon, title, detail, onPress }: {
  icon: SymbolName, title: string, detail: string, onPress?: () => void
}) {
  const c = usePalette()
  const content = <View style={[s.note, { backgroundColor: c.soft }]}>
    <Icon name={icon} color={c.active} />
    <View style={{ flex: 1, gap: 5 }}><Title>{title}</Title><Hint>{detail}</Hint></View>
    {onPress && <Icon name="arrow" color={c.active} />}
  </View>
  return onPress ? <Pressable accessibilityRole="button" onPress={onPress}
    style={({ pressed }) => ({ opacity: pressed ? 0.7 : 1 })}>{content}</Pressable> : content
}
export function Link ({ children, onPress }: { children: string, onPress: () => void }) {
  const c = usePalette()
  return <Pressable onPress={onPress} accessibilityRole="button" style={({ pressed }) => [s.link, { opacity: pressed ? 0.6 : 1 }]}>
    <Icon name="back" color={c.active} size={20}/><Text style={{ color: c.active, fontSize: 15, fontWeight: '600' }}>{children}</Text>
  </Pressable>
}
const s = StyleSheet.create({
  badge: { height: 80, width: 80, borderRadius: 40, alignSelf: 'center', alignItems: 'center', justifyContent: 'center', backgroundColor: '#d3f596' },
  link: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44, alignSelf: 'flex-start' },
  line: { flexDirection: 'row', gap: 12, justifyContent: 'space-between', borderBottomWidth: StyleSheet.hairlineWidth, paddingVertical: 13 },
  note: { flexDirection: 'row', alignItems: 'flex-start', borderRadius: 18, padding: 16, gap: 12 }
})
