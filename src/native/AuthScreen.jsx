import React, { useState } from 'react';
import { ActivityIndicator, Keyboard, Pressable, SafeAreaView, ScrollView, StatusBar, StyleSheet, Text, TextInput, TouchableWithoutFeedback, View } from 'react-native';
import { api, saveToken } from '../api';

export default function AuthScreen({ onAuthenticated }) {
  const [mode, setMode] = useState('login');
  const [role, setRole] = useState('customer');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit() {
    setError(''); setBusy(true);
    try {
      const result = mode === 'register'
        ? await api('/auth/register', { method: 'POST', body: { name, email, password, phone, role } })
        : await api('/auth/login', { method: 'POST', body: { email, password } });
      await saveToken(result.token);
      onAuthenticated(result.user);
    } catch (e) { setError(e.message); }
    finally { setBusy(false); }
  }

  return <TouchableWithoutFeedback onPress={Keyboard.dismiss} accessible={false}><SafeAreaView style={s.safe}><StatusBar barStyle="dark-content" backgroundColor="#f6f7f5"/><ScrollView keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" contentContainerStyle={s.authScroll}><View style={s.card}>
    <View style={s.brand}><Text style={s.mark}>t</Text><Text style={s.brandName}>taskly<Text style={{color:'#91ad61'}}>.</Text></Text></View>
    <Text style={s.eyebrow}>GOOD HELP, CLOSE BY</Text>
    <Text style={s.title}>{mode === 'login' ? 'Welcome back.' : 'Join your neighbourhood.'}</Text>
    <Text style={s.subtitle}>Find a hand or lend one, right here in Matinkylä.</Text>
    {mode === 'register' && <><Text style={s.label}>I’m joining as</Text><View style={s.roles}>{[['customer','I need a hand'],['worker','I want to help']].map(([value,label])=><Pressable key={value} onPress={()=>setRole(value)} style={[s.role,role===value&&s.roleActive]}><Text style={[s.roleText,role===value&&s.roleTextActive]}>{label}</Text></Pressable>)}</View><Text style={s.label}>Your name</Text><TextInput value={name} onChangeText={setName} placeholder="Full name" autoCapitalize="words" style={s.input}/><Text style={s.label}>Phone number <Text style={s.optional}>Optional</Text></Text><TextInput value={phone} onChangeText={setPhone} placeholder="+358 ..." keyboardType="phone-pad" style={s.input}/></>}
    <Text style={s.label}>Email</Text><TextInput value={email} onChangeText={setEmail} placeholder="you@example.com" autoCapitalize="none" keyboardType="email-address" style={s.input}/>
    <Text style={s.label}>Password</Text><TextInput value={password} onChangeText={setPassword} placeholder={mode==='register'?'At least 8 characters':'Your password'} secureTextEntry style={s.input}/>
    {error ? <Text style={s.error}>{error}</Text> : null}
    <Pressable onPress={submit} disabled={busy} style={[s.primary,busy&&{opacity:.7}]}>{busy?<ActivityIndicator color="#fff"/>:<Text style={s.primaryText}>{mode==='login'?'Log in':'Create account'}</Text>}</Pressable>
    <View style={s.switchRow}><Text style={s.switchText}>{mode==='login'?'New to Taskly?':'Already have an account?'}</Text><Pressable onPress={()=>{setMode(mode==='login'?'register':'login');setError('')}}><Text style={s.switchLink}>{mode==='login'?' Sign up':' Log in'}</Text></Pressable></View>
    <View style={s.service}><Text style={s.shield}>✦</Text><Text style={s.serviceText}>Matinkylä launch area · passwords are securely hashed</Text></View>
  </View></ScrollView></SafeAreaView></TouchableWithoutFeedback>;
}

const s=StyleSheet.create({safe:{flex:1,backgroundColor:'#f6f7f5'},authScroll:{flexGrow:1,justifyContent:'center',padding:20,paddingVertical:24},card:{width:'100%',maxWidth:440,alignSelf:'center',backgroundColor:'#fff',borderRadius:18,padding:24,borderWidth:1,borderColor:'#e8ece7',elevation:3},brand:{flexDirection:'row',alignItems:'center',gap:8,marginBottom:27},mark:{width:31,height:31,textAlign:'center',textAlignVertical:'center',borderRadius:10,backgroundColor:'#285b48',color:'#e6f4a8',fontSize:22,fontWeight:'800'},brandName:{fontSize:22,fontWeight:'800',letterSpacing:-1,color:'#202b27'},eyebrow:{fontSize:9,fontWeight:'800',letterSpacing:1.6,color:'#819078'},title:{fontSize:27,fontWeight:'800',letterSpacing:-1,color:'#24342d',marginTop:8},subtitle:{fontSize:12,color:'#849089',marginTop:5,marginBottom:22},label:{fontSize:10,fontWeight:'700',color:'#526158',marginBottom:6},optional:{fontWeight:'400',color:'#a1aaa2'},input:{height:45,borderWidth:1,borderColor:'#e4e9e3',borderRadius:8,backgroundColor:'#fbfcfb',paddingHorizontal:12,fontSize:12,color:'#344339',marginBottom:14},roles:{flexDirection:'row',gap:8,marginBottom:16},role:{flex:1,height:43,borderWidth:1,borderColor:'#e4e9e3',borderRadius:8,alignItems:'center',justifyContent:'center'},roleActive:{backgroundColor:'#edf3e9',borderColor:'#9db797'},roleText:{fontSize:11,color:'#758078'},roleTextActive:{fontWeight:'700',color:'#365a3e'},primary:{height:46,backgroundColor:'#285b48',borderRadius:8,alignItems:'center',justifyContent:'center',marginTop:3},primaryText:{color:'#fff',fontWeight:'700',fontSize:12},switchRow:{flexDirection:'row',justifyContent:'center',marginTop:17},switchText:{fontSize:11,color:'#849089'},switchLink:{fontSize:11,fontWeight:'700',color:'#557b53'},error:{fontSize:10,color:'#a84f43',marginBottom:11},service:{borderTopWidth:1,borderTopColor:'#edf0ec',marginTop:19,paddingTop:14,flexDirection:'row',alignItems:'center',justifyContent:'center',gap:6},shield:{color:'#88a46d',fontSize:12},serviceText:{fontSize:8,color:'#8b968e'}});
