const PLAYER=String.raw`-- MIDI2Lua 1.5 | LocalScript | StarterPlayerScripts
-- PianoKey in PlayerGui takes priority over Studio keyboard input.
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
local gui=make("ScreenGui",nil,{Name="MIDI2Lua",ResetOnSpawn=false,DisplayOrder=40})
local function initialize()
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
local frame=box(gui,-163,-70,327,140,dark)
frame.Position=UDim2.new(.5,-163,.5,-70)
frame.Active=true
local body=box(frame,0,0,327,140)
local settings=box(frame,0,140,327,216)
settings.Visible=false
local expanded,mini=false,false
local waiting
local refresh
local function resize()
    body.Visible=not mini
    settings.Visible=expanded and not mini
    frame.Size=xy(327,mini and 31 or (expanded and 356 or 140))
    if not settings.Visible then waiting=nil if refresh then refresh() end end
    local size=gui.AbsoluteSize
    if size.Y>0 then
        local pos=frame.AbsolutePosition
        frame.Position=xy(pos.X,math.clamp(pos.Y,0,math.max(0,size.Y-frame.Size.Y.Offset)))
    end
end
local function button(parent,x,y,w,h,label,color,fn)
    local b=box(parent,x,y,w,h,color,label,true)
    bind(b.Activated,fn)
    return b
end
local initialBPM=@BPM@
local margin=0
local function togglePanel()
    if mini then mini=false else expanded=not expanded end
    resize()
end
local small=button(frame,0,0,302,31,title.."   +",nil,togglePanel)
small.Visible=false
local alive=true
local active={}
local layout="1!2@34$5%6^78*9(0qQwWeErtTyYuiIoOpPasSdDfgGhHjJklLzZxcCvVbBnm"
local digits={"Zero","One","Two","Three","Four","Five","Six","Seven","Eight","Nine"}
local bindings,reserved={},{}
for midi=21,108 do
    local symbol,key,modifier
    if midi<36 or midi>96 then
        local n=midi<36 and midi-20 or midi-96
        local extra=midi<36 and "1234567890qwert" or "muiopasdfghj"
        key=extra:sub(n,n)
        symbol=midi==97 and "M" or "Ctrl+"..key
        modifier=midi==97 and "LeftShift" or "LeftControl"
    else
        local n=midi-35
        symbol=layout:sub(n,n)
        if symbol:match("[a-z0-9]") then
            key=symbol
        else
            modifier="LeftShift"
            key=layout:sub(n-1,n-1)
        end
    end
    local name=tonumber(key) and digits[tonumber(key)+1] or key:upper()
    reserved[name]=true
    if modifier then reserved[modifier]=true end
    bindings[midi]={symbol=symbol,code=Enum.KeyCode[name],mod=modifier and Enum.KeyCode[modifier]}
end
local virtual,bridge,manager
local failed=false
local held={}
local hint
local function output()
    failed=false
    manager=nil
    local event=root:FindFirstChild("PianoKey")
    if event and event:IsA("BindableEvent") then
        bridge=event
        hint.Text="PianoKey  +"
        return true
    end
    bridge=nil
    if not virtual and run:IsStudio() then
        local ok,device=pcall(function() return input:CreateVirtualInput() end)
        if ok then virtual=device end
    end
    if virtual then hint.Text="Keyboard  +" return true end
    if bus:GetAttribute("Connected") then hint.Text="Piano event  +" return true end
    local ok,service=pcall(function()
        return game:GetService("VirtualInputManager")
    end)
    if ok and service then
        manager=service
        hint.Text="VIM pending"
        return true
    end
    hint.Text="VIM unavailable"
    warn("MIDI2Lua: VirtualInputManager unavailable: "..tostring(service))
    return false
end
local function send(down,code)
    if down and failed then return false end
    local ok,err=pcall(function()
        if manager then
            manager:SendKeyEvent(down,code,false,game)
        else
            virtual:SendKey(down,code,false)
        end
    end)
    if not ok then
        if not failed then warn("MIDI2Lua: "..tostring(err)) end
        failed=true
        hint.Text=manager and "VIM rejected" or "Input failed"
    elseif manager and not failed and hint.Text=="VIM pending" then
        hint.Text="VIM  +"
    end
    return ok
end
local function press(id,a,v)
    local b=bindings[a.key]
    if bridge then
        a.event=bridge
        bridge:Fire(true,b.symbol,v,id,a.key,a.channel)
    elseif (virtual or manager) and not input:GetFocusedTextBox() then
        -- A shifted note and its natural share a physical key.
        if held[b.code] then
            send(false,b.code)
            held[b.code]=nil
        end
        local mod=b.mod
        if mod and not send(true,mod) then return end
        if send(true,b.code) then held[b.code]=id end
        if mod then send(false,mod) end
    end
end
local function release(id)
    local a=active[id]
    local b=bindings[a.key]
    if a.event then
        a.event:Fire(false,b.symbol,0,id,a.key,a.channel)
    elseif held[b.code]==id then
        send(false,b.code)
        held[b.code]=nil
    end
    bus:Fire("off",a.key,0,id,a.channel,b.symbol)
    active[id]=nil
end
local function silence()
    for id in pairs(active) do release(id) end
end
local function cleanup()
    if not alive then return end
    alive=false
    pcall(silence)
    for _,conn in ipairs(connections) do conn:Disconnect() end
    table.clear(connections)
end
local function close()
    if not alive then return end
    cleanup()
    gui:Destroy()
end
bind(gui.Destroying,cleanup)
if typeof(script)=="Instance" then
    bind(script.Destroying,close)
end
local exitButton=button(frame,303,0,24,20,"X",nil,close)
exitButton.Name="Close"
exitButton.ZIndex=10
exitButton.TextSize=16
button(settings,278,3,42,30,"X",slate,close)
button(settings,230,3,42,30,"-",slate,function()
    mini=true
    small.Visible=true
    resize()
end)
box(settings,8,3,215,30,nil,title)
bind(small.Activated,function() small.Visible=false end)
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
    if margin>0 then
        local remaining=math.max(0,finish-position())
        finish-=remaining*math.random()*margin/100
    end
    active[id]={key=k,finish=finish,channel=c}
    press(id,active[id],v)
    bus:Fire("on",k,v,id,c,bindings[k].symbol)
end
local bi,index,last,serial=1,1,0,0
local pitches={}
for k,b in pairs(bindings) do pitches[b.symbol]=k end
-- Compile a readable block on first use. All subsequent seeks use packed bytes.
local function materialize(block)
    if type(block[3])=="string" then return block[3] end
    local bytes={}
    local delta,cursor=0,1
    local function encode(n)
        while n>=32 do
            table.insert(bytes,string.char(80+n%32))
            n=math.floor(n/32)
        end
        table.insert(bytes,string.char(48+n))
    end
    local function rest(beats,bpm)
        delta+=math.round(beats*60000/bpm)
    end
    local function keypress(symbol,beats,bpm)
        encode(delta)
        encode(math.max(1,math.round(beats*60000/bpm)))
        encode(pitches[symbol])
        local x,y=string.byte(block[4],cursor,cursor+1)
        local value=(x-40)*47+y-40
        encode(value%128)
        encode(math.floor(value/128))
        cursor+=2
        delta=0
    end
    block[3](keypress,rest,initialBPM)
    block[4]=nil
    block[3]=table.concat(bytes)
    return block[3]
end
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
            data=materialize(b)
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
local draw,stop
local function seek(ms)
    silence()
    bi,index,serial=1,1,0
    resetClock(math.clamp(ms,0,total))
    if playing then
        pump(base)
        if failed then stop() return end
    end
    if draw then draw(base) end
end
local play,rate,pitch,repeatBtn,bpmLabel,triangle,pauseIcon
local function toggle()
    local ms=position()
    if not playing and not output() then return end
    playing=not playing
    triangle.Visible=not playing
    pauseIcon.Visible=playing
    seek(ms>=total and 0 or ms)
end
stop=function()
    playing=false
    triangle.Visible=true pauseIcon.Visible=false
    seek(0)
end
local function setRate(value)
    resetClock(position())
    speed=math.clamp(value,.1,3)
    rate.Text=string.format("Speed  %.2fx",speed)
    bpmLabel.Text="BPM: "..tostring(math.round(initialBPM*speed*10)/10)
end
local function changeSpeed(delta)
    setRate(math.round((speed+delta)*10)/10)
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
play=button(body,12,8,50,50,"",nil,toggle)
triangle=box(play,17,11,18,28)
for j=0,13 do
    local stripe=box(triangle,j,j,1,28-2*j,white)
    stripe:FindFirstChildOfClass("UICorner"):Destroy()
end
pauseIcon=box(play,14,12,22,26)
box(pauseIcon,0,0,7,26,white)
box(pauseIcon,14,0,7,26,white)
pauseIcon.Visible=false
local stopBtn=button(body,81,8,50,50,"",nil,stop)
local square=box(stopBtn,14,14,22,22,white)
square:FindFirstChildOfClass("UICorner").CornerRadius=UDim.new(0,4)
local function field(x,y,w,h,label,size)
    local obj=box(body,x,y,w,h,slate,label)
    obj:FindFirstChildOfClass("UICorner"):Destroy()
    obj.TextSize=size
    make("UIStroke",obj,{ApplyStrokeMode=Enum.ApplyStrokeMode.Border,Color=rgb(63,67,84),Thickness=4,LineJoinMode=Enum.LineJoinMode.Miter})
    return obj
end
local function arrow(x,y,w,label,fn)
    local a=button(body,x,y,w,34,label,nil,fn)
    a.TextSize=25
end
bpmLabel=field(166,17,122,34,"",26)
arrow(132,17,34,"^",function() setRate(speed+10/initialBPM) end)
arrow(288,21,34,"v",function() setRate(speed-10/initialBPM) end)
local marginLabel=field(40,71,117,31,"error margin: 0",18)
local function vary(d)
    margin=math.clamp(margin+d,0,99)
    marginLabel.Text="error margin: "..margin
end
arrow(6,69,30,"↑",function() vary(1) end)
arrow(161,69,24,"↓",function() vary(-1) end)
local info=button(body,187,66,116,39,"",white,togglePanel)
info:FindFirstChildOfClass("UICorner"):Destroy()
local caption=box(info,2,0,112,14,nil,title)
local timer=box(info,1,13,114,13,nil,"")
hint=box(info,1,25,114,13,nil,"settings  +")
for _,label in ipairs({caption,timer,hint}) do
    label.TextSize=13
    label.Font=Enum.Font.SourceSans
    label.TextColor3=rgb(12,12,14)
end
button(settings,4,39,30,29,"-",nil,function() changeSpeed(-.1) end)
rate=box(settings,34,39,96,29,slate,"")
button(settings,130,39,30,29,"+",nil,function() changeSpeed(.1) end)
button(settings,160,39,27,29,"-",nil,function() transpose(-1) end)
pitch=box(settings,187,39,110,29,slate,"Transpose  +0")
button(settings,297,39,27,29,"+",nil,function() transpose(1) end)
repeatBtn=button(settings,12,74,99,29,"Loop  OFF",slate,looping)
box(settings,115,74,200,29,nil,"Keyboard shortcuts")
setRate(1)
local hit=box(body,23,113,280,21,nil,"",true)
local bar=box(hit,0,8,280,5,rgb(50,50,60))
local fill=box(bar,0,0,0,5,slate)
local knob=box(bar,-5,-3,10,10,white)
local function stamp(ms)
    return string.format("%02d:%02d",math.floor(ms/60000),math.floor(ms/1000)%60)
end
local lastText=""
draw=function(ms)
    local x=math.round(280*math.clamp(ms/total,0,1))
    fill.Size=xy(x,5)
    knob.Position=xy(x-5,-3)
    local text=stamp(ms).."  /  "..stamp(total)
    if text~=lastText then timer.Text=text lastText=text end
end
local actions={toggle,stop,looping,function() seek(position()-5000) end,function() seek(position()+5000) end,close}
local keys={"Insert","Home","End","Left","Right","Delete"}
local labels={"Play","Stop","Loop","-5 sec","+5 sec","Close"}
local buttons={}
refresh=function()
    for j,b in ipairs(buttons) do b.Text=labels[j].."  "..(waiting==j and "..." or keys[j]) end
end
for j=1,#actions do
    buttons[j]=button(settings,12+((j-1)%3)*102,105+math.floor((j-1)/3)*35,98,30,"",slate,function()
        waiting=j
        refresh()
    end)
end
refresh()
box(settings,8,174,311,26,nil,"Pick a non-piano key. Esc cancels.")
local drag,start,origin,scrub
local mouse=Enum.UserInputType.MouseButton1
local touch=Enum.UserInputType.Touch
bind(frame.InputBegan,function(i)
    if i.UserInputType==mouse or i.UserInputType==touch then
        local y=i.Position.Y-frame.AbsolutePosition.Y
        if not mini and y>=110 and y<=136 then return end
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
bind(input.TextBoxFocused,function()
    if playing then toggle() end
end)
bind(input.WindowFocusReleased,function()
    drag,scrub=nil,nil
    if playing then toggle() end
end)
bind(input.InputChanged,function(i)
    local move=i.UserInputType==Enum.UserInputType.MouseMovement
    if drag and (i==drag or move) then
        local d=i.Position-start
        local size=gui.AbsoluteSize
        frame.Position=xy(math.clamp(origin.X+d.X,0,math.max(0,size.X-327)),math.clamp(origin.Y+d.Y,0,math.max(0,size.Y-frame.AbsoluteSize.Y)))
    elseif scrub and (i==scrub or move) then base=target(i) draw(base) end
end)
bind(input.InputEnded,function(i)
    if i==drag or i.UserInputType==mouse then drag=nil end
    if scrub and (i==scrub or i.UserInputType==mouse) then scrub=nil seek(base) end
end)
bind(input.InputBegan,function(i,used)
    if i.UserInputType~=Enum.UserInputType.Keyboard or input:GetFocusedTextBox() or scrub then return end
    local key=i.KeyCode.Name
    if reserved[key] then return end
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
    if scrub or not playing then return end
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
        else
            pump(ms)
            if failed then stop() return end
        end
    end
    draw(ms)
end)
-- Publish only after every control and connection is ready.
gui.Parent=root
end
local ok,reason=pcall(initialize)
if not ok then
    for _,conn in ipairs(connections) do conn:Disconnect() end
    gui:Destroy()
    warn("MIDI2Lua 1.5: "..tostring(reason))
end
`;
