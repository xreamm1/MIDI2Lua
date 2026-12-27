const PLAYER=String.raw`-- MIDI2Lua | LocalScript | StarterPlayerScripts
-- Set monitor to false when using your project's piano.
local monitor = true
local title, total, low, high = @TITLE@, @TOTAL@, @LOW@, @HIGH@
local blocks = {
@DATA@
}
local input=game:GetService("UserInputService")
local run=game:GetService("RunService")
local player=game:GetService("Players").LocalPlayer
local root=player:WaitForChild("PlayerGui")
local old=root:FindFirstChild("MIDI2Lua")
if old then old:Destroy() end
local rgb,xy=Color3.fromRGB,UDim2.fromOffset
local dark,slate,white=rgb(33,33,41),rgb(76,82,101),rgb(255,255,255)
local connections={}
local function bind(signal,fn)
    table.insert(connections,signal:Connect(fn))
end
local function make(class,parent,props)
    local obj=Instance.new(class)
    for k,v in pairs(props) do obj[k]=v end
    obj.Parent=parent
    return obj
end
local gui=make("ScreenGui",root,{Name="MIDI2Lua",ResetOnSpawn=false,DisplayOrder=40})
local bus=make("BindableEvent",gui,{Name="Piano"})
local function box(parent,x,y,w,h,color,text,button)
    local obj=make(text and (button and "TextButton" or "TextLabel") or "Frame",parent,{
        Position=xy(x,y),Size=xy(w,h),BackgroundColor3=color or dark,
        BackgroundTransparency=color and 0 or 1,BorderSizePixel=0})
    if color then make("UICorner",obj,{CornerRadius=UDim.new(0,math.min(7,h/2))}) end
    if text then
        obj.Text=text
        obj.TextColor3=white
        obj.Font=Enum.Font.SourceSansBold
        obj.TextSize=15
        obj.TextTruncate=Enum.TextTruncate.AtEnd
    end
    return obj
end
local frame=box(gui,-163,-88,327,176,dark)
frame.Position=UDim2.new(.5,-163,.5,-88)
frame.Active=true
local header=box(frame,12,0,222,31,nil,title)
header.TextXAlignment=Enum.TextXAlignment.Left
local function button(parent,x,y,w,h,label,color,fn)
    local b=box(parent,x,y,w,h,color,label,true)
    bind(b.Activated,fn)
    return b
end
local body=box(frame,0,31,327,145)
local settings=box(body,0,145,327,110)
settings.Visible=false
local function resize()
    frame.Size=xy(327,body.Visible and (settings.Visible and 286 or 176) or 31)
end
button(frame,235,0,30,30,"Keys",nil,function()
    body.Visible=true
    settings.Visible=not settings.Visible
    resize()
end)
local mini
mini=button(frame,265,0,30,30,"-",nil,function()
    body.Visible=not body.Visible
    mini.Text=body.Visible and "-" or "+"
    resize()
end)
local alive=true
local active,pool={},{}
local created=0
local function release(id)
    local a=active[id]
    if a.sound then
        a.sound:Stop()
        table.insert(pool,a.sound)
    end
    bus:Fire("off",a.key,0,id,a.channel)
    active[id]=nil
end
local function silence()
    for id in pairs(active) do release(id) end
end
local function cleanup()
    if not alive then return end
    alive=false
    silence()
    for _,conn in ipairs(connections) do conn:Disconnect() end
    table.clear(connections)
end
local function close()
    cleanup()
    gui:Destroy()
end
bind(gui.Destroying,cleanup)
bind(script.Destroying,close)
button(frame,295,0,30,30,"X",nil,close)
local speed,shift,loop=1,0,false
local playing,base,anchor=false,0,0
local clock=os.clock
local function position()
    return playing and base+(clock()-anchor)*1000*speed or base
end
local function resetClock(ms)
    base,anchor=ms,clock()
end
local function note(id,k,v,finish,c)
    k+=shift
    while k<low do k+=12 end
    while k>high do k-=12 end
    local sound
    if monitor then
        sound=table.remove(pool)
        if not sound and created<48 then
            created+=1
            sound=make("Sound",gui,{SoundId="rbxasset://sounds/volume_slider.ogg",Looped=true})
        end
        if sound then
            sound.Volume=v/127*.12
            sound.PlaybackSpeed=2^((k-67)/12)
            sound:Play()
        end
    end
    active[id]={key=k,finish=finish,sound=sound,channel=c}
    bus:Fire("on",k,v,id,c)
end
local bi,index,last,serial=1,1,0,0
local data=""
local function number()
    local value,m=0,1
    repeat
        local b=string.byte(data,index)-48
        index+=1
        value+=(b%32)*m
        if b<32 then return value end
        m*=32
    until false
end
local function pump(ms)
    for id,a in pairs(active) do if a.finish<=ms then release(id) end end
    while bi<=#blocks do
        local b=blocks[bi]
        if b[1]>ms then break end
        if b[2]>ms then
            data=b[3]
            if index==1 then last=b[1] end
            while index<=#data do
                local mark=index
                local start=last+number()
                if start>ms then index=mark return end
                last=start
                local finish=start+number()
                local k,v,c=number(),number(),number()
                serial+=1
                if finish>ms then note(serial,k,v,finish,c) end
            end
        end
        index=1
        bi+=1
    end
end
local function seek(ms)
    silence()
    bi,index,serial=1,1,0
    resetClock(math.clamp(ms,0,total))
    if playing then pump(base) end
end
local play,rate,pitch,repeatBtn
local function toggle()
    local ms=position()
    playing=not playing
    play.Text=playing and "II" or (ms>0 and ms<total and "Resume" or "Play")
    seek(ms>=total and 0 or ms)
end
local function stop()
    playing=false
    play.Text="Play"
    seek(0)
end
local function changeSpeed(delta)
    resetClock(position())
    speed=math.clamp(math.round((speed+delta)*10)/10,.1,3)
    rate.Text=string.format("Speed  %.1fx",speed)
end
local function transpose(delta)
    shift=math.clamp(shift+delta,-36,36)
    pitch.Text=string.format("Transpose  %+d",shift)
    seek(position())
end
local function looping()
    loop=not loop
    repeatBtn.Text=loop and "Loop  ON" or "Loop  OFF"
    repeatBtn.BackgroundColor3=loop and rgb(55,114,94) or slate
end
play=button(body,12,8,50,50,"Play",slate,toggle)
button(body,77,8,50,50,"Stop",slate,stop)
button(body,132,16,34,34,"+",nil,function() changeSpeed(.1) end)
rate=box(body,166,16,122,34,slate,"Speed  1.0x")
button(body,288,16,34,34,"-",nil,function() changeSpeed(-.1) end)
button(body,6,69,34,31,"+",nil,function() transpose(1) end)
pitch=box(body,40,69,117,31,slate,"Transpose  +0")
button(body,157,69,34,31,"-",nil,function() transpose(-1) end)
repeatBtn=button(body,196,69,117,31,"Loop  OFF",slate,looping)
local hit=box(body,23,105,280,21,nil,"",true)
local bar=box(hit,0,8,280,5,rgb(50,50,60))
local fill=box(bar,0,0,0,5,slate)
local knob=box(bar,-5,-3,10,10,white)
local timer=box(body,12,123,303,18,nil,"")
timer.TextSize=13
local function stamp(ms)
    return string.format("%02d:%02d",math.floor(ms/60000),math.floor(ms/1000)%60)
end
local lastText=""
local function draw(ms)
    local x=math.round(280*math.clamp(ms/total,0,1))
    fill.Size=xy(x,5)
    knob.Position=xy(x-5,-3)
    local text=stamp(ms).."  /  "..stamp(total)
    if text~=lastText then timer.Text=text lastText=text end
end
local actions={toggle,stop,looping,function() seek(position()-5000) end,function() seek(position()+5000) end,close}
local keys={"P","O","L","Left","Right","X"}
local labels={"Play","Stop","Loop","-5 sec","+5 sec","Close"}
local buttons={}
local waiting
local function refresh()
    for j,b in ipairs(buttons) do b.Text=labels[j].."  "..(waiting==j and "..." or keys[j]) end
end
for j=1,#actions do
    buttons[j]=button(settings,12+((j-1)%3)*102,5+math.floor((j-1)/3)*35,98,30,"",slate,function()
        waiting=j
        refresh()
    end)
end
refresh()
box(settings,8,74,311,26,nil,"Click an action, then press a key. Esc cancels.")
local drag,start,origin,scrub
local mouse=Enum.UserInputType.MouseButton1
local touch=Enum.UserInputType.Touch
bind(header.InputBegan,function(i)
    if i.UserInputType==mouse or i.UserInputType==touch then
        drag,start,origin=i,i.Position,frame.AbsolutePosition
    end
end)
local function target(i)
    return total*math.clamp((i.Position.X-bar.AbsolutePosition.X)/bar.AbsoluteSize.X,0,1)
end
bind(hit.InputBegan,function(i)
    if i.UserInputType==mouse or i.UserInputType==touch then
        scrub=i
        base=target(i)
        silence()
        draw(base)
    end
end)
bind(input.InputChanged,function(i)
    local move=i.UserInputType==Enum.UserInputType.MouseMovement
    if drag and (i==drag or move) then
        local d=i.Position-start
        local size=gui.AbsoluteSize
        frame.Position=xy(math.clamp(origin.X+d.X,0,math.max(0,size.X-327)),math.clamp(origin.Y+d.Y,0,math.max(0,size.Y-31)))
    elseif scrub and (i==scrub or move) then base=target(i) draw(base) end
end)
bind(input.InputEnded,function(i)
    if i==drag or i.UserInputType==mouse then drag=nil end
    if scrub and (i==scrub or i.UserInputType==mouse) then scrub=nil seek(base) end
end)
bind(input.InputBegan,function(i,used)
    if i.UserInputType~=Enum.UserInputType.Keyboard or input:GetFocusedTextBox() or scrub then return end
    local key=i.KeyCode.Name
    if waiting then
        local j=table.find(keys,key)
        if key~="Escape" and key~="Unknown" then
            if j then keys[j]=keys[waiting] end
            keys[waiting]=key
        end
        waiting=nil
        refresh()
    elseif not used then
        local j=table.find(keys,key)
        if j then actions[j]() end
    end
end)
draw(0)
bind(run.Heartbeat,function()
    if scrub then return end
    local ms=position()
    if playing then
        if ms>=total then
            if loop then
                local now=clock()
                local t=(base+(now-anchor)*1000*speed)%total
                seek(t)
                anchor=now
            else stop() end
            ms=base
        else pump(ms) end
    end
    draw(ms)
end)
`;
