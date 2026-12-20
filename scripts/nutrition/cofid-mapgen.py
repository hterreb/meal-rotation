# Writes scripts/nutrition/cofid-map.json from the hand-chosen catalog-id -> CoFID food code table below.
# CoFID food names are looked up in the downloaded table (for review). Fails loudly on an unknown code or catalog id.
# Usage: python3 -I cofid-mapgen.py <cofid.xlsx> <cat.tsv from cofid-catalog.py> <out json>
import sys,json,openpyxl
M='''
tomato 13-517;cherry_tomato 13-519;cucumber 13-523;bell_pepper 13-524;zucchini 13-627;eggplant 13-161;carrot 13-496;onion 13-499;red_onion 13-499;
spring_onion 13-352;shallot 13-342;garlic 13-244;ginger 13-890;potato 13-489;sweet_potato 13-463;broccoli 13-502;cauliflower 13-512;spinach 13-572;
lettuce 13-520;iceberg_lettuce 13-520;salad_mix 13-520;arugula 13-522;kale 13-234;white_cabbage 13-509;red_cabbage 13-190;savoy_cabbage 13-582;pointed_cabbage 13-582;
chinese_cabbage 13-187;leek 13-624;celery 13-636;celeriac 13-219;fennel 13-241;mushroom 13-505;green_beans 13-514;asparagus 13-157;beetroot 13-164;radish 13-656;
pumpkin 13-326;butternut_squash 13-355;avocado 14-386;lemon 14-278;lime 14-132;orange 14-327;mandarin 14-327;apple 14-319;banana 14-318;pear 14-365;grapes 14-350;
strawberry 14-324;blueberry 14-325;raspberry 14-375;mango 14-378;pineapple 14-376;peach 14-299;melon 14-354;watermelon 14-296;parsley 13-844;cilantro 13-888;basil 13-804;
mint 13-836;dill 13-824;chives 13-887;rosemary 13-892;thyme 13-893;sage 13-853;chili_pepper 13-317;kohlrabi 13-261;parsnip 13-312;sprouts 13-177;beansprouts 13-426;
curry_leaves 13-821;plum 14-372;cherries 14-382;kiwi 14-371;pomegranate 14-226;rhubarb 14-252;swede 13-359;chard 13-223;sugar_snap_peas 13-143;fresh_peas 13-438;
corn_on_the_cob 13-622;grapefruit 14-384;blackberry 14-388;redcurrant 14-249;nectarine 14-380;apricot 14-025;fig 14-091;persimmon 14-259;passion_fruit 14-178;
coconut 14-816;turnip 13-389;chicory 13-225;artichoke 13-153;peas 13-527;
bread 11-980;toast_bread 11-980;baguette 11-978;bread_rolls 11-1006;burger_buns 11-1006;tortilla 11-925;pita 11-974;naan 11-973;puff_pastry 11-852;shortcrust_pastry 11-851;
wholemeal_bread 11-981;croissants 11-988;crispbread 11-822;bagels 11-970;pizza_dough 11-1016;pizza_base 11-1016;muffins 11-738;danish_pastries 11-841;rusks 11-940;
chicken_breast 18-290;chicken_thigh 18-289;whole_chicken 18-297;chicken_wings 18-295;minced_beef 18-469;beef_steak 18-065;pork_chop 18-536;pork_belly 18-557;pork_fillet 18-511;
spare_ribs 18-609;bacon 19-497;bacon_lardons 19-497;ham 19-496;cured_ham 19-496;sausage 19-510;salami 19-517;chorizo 19-516;frankfurters 19-495;liver_sausage 19-106;
turkey 18-349;lamb 18-478;minced_lamb 18-481;veal 18-486;duck_breast 18-489;burger_patties 19-651;salmon 16-356;smoked_salmon 16-412;cod 16-372;shrimp 16-387;
sea_bass 16-385;trout 16-395;mackerel 16-393;smoked_mackerel 16-414;herring 16-175;mussels 16-497;squid 16-263;
milk 12-596;butter 17-685;margarine 12-500;egg 12-937;cream 12-332;whipping_cream 12-333;creme_fraiche 12-335;yogurt 12-184;greek_yogurt 12-555;fruit_yogurt 12-375;
quark 12-174;cheese 12-346;cheddar 12-346;parmesan 12-526;mozzarella 12-360;feta 12-525;gouda 12-358;emmental 12-493;gruyere 12-164;mascarpone 12-490;ricotta 12-176;
halloumi 12-496;goat_cheese 12-357;cottage_cheese 12-539;blue_cheese 12-367;brie 12-344;sliced_cheese 12-527;soy_milk 12-524;tofu 13-570;condensed_milk 12-520;
ghee 17-640;custard 12-543;ice_cream 12-508;garlic_bread 11-937;
pasta 11-716;spaghetti 11-716;penne 11-716;lasagne 11-716;fusilli 11-716;wholewheat_pasta 11-718;fresh_pasta 11-726;tagliatelle 11-715;rice 11-861;basmati 11-857;
brown_rice 11-868;risotto_rice 11-878;pudding_rice 11-865;wild_rice 11-872;microwave_rice 11-884;couscous 11-901;quinoa 14-843;oats 11-788;bulgur 11-904;
egg_noodles 11-719;lentils 13-089;red_lentils 13-657;polenta 11-011;muesli 11-780;barley 11-002;semolina 11-903;dried_beans 13-086;dried_chickpeas 13-074;
instant_mash 13-598;cornflakes 11-742;wheat_biscuits 11-773;
canned_tomatoes 13-530;tomato_paste 13-531;coconut_milk 14-889;chickpeas 13-670;kidney_beans 13-660;white_beans 13-666;sweetcorn 13-529;tuna 16-416;olives 14-340;
gherkins 13-246;pesto 17-622;tahini 14-847;peanut_butter 14-892;jam 17-073;stock_cubes 17-727;chicken_broth 17-681;liquid_stock 17-681;sauerkraut 13-336;hummus 13-556;
baked_beans 13-532;anchovies 16-448;hazelnut_spread 17-687;sardines 16-440;pickled_beetroot 13-166;tinned_fruit 14-097;tinned_soup 17-712;marmalade 17-078;
yeast_extract 17-517;lemon_curd 17-762;
flour 11-886;wholemeal_flour 11-889;self_raising_flour 11-888;bread_flour 11-887;rye_flour 11-897;sugar 17-063;brown_sugar 17-060;powdered_sugar 17-062;
baking_powder 17-355;baking_soda 17-356;yeast 17-379;dried_yeast 17-379;fresh_yeast 17-378;cocoa 12-545;chocolate 17-491;cooking_chocolate 17-491;honey 17-050;
golden_syrup 17-065;almonds 14-896;ground_almonds 14-870;walnuts 14-879;cashews 14-811;peanuts 14-877;hazelnuts 14-874;pine_nuts 14-839;pecans 14-837;
sesame 14-844;sunflower_seeds 14-845;pumpkin_seeds 14-842;poppy_seeds 13-849;raisins 14-393;coconut_flakes 14-873;biscuits 11-796;dried_apricots 14-031;dates 14-394;
prunes 14-231;dried_figs 14-092;chestnuts 14-813;gelatine 17-360;marzipan 14-875;custard_powder 11-1138;crisps 17-671;tortilla_chips 17-644;popcorn 17-692;
crackers 11-820;sweets 17-101;liquorice 17-777;cereal_bars 11-819;
salt 17-367;black_pepper 13-880;paprika_powder 13-879;smoked_paprika 13-879;chili_flakes 13-873;cayenne 13-873;cumin 13-889;ground_coriander 13-875;turmeric 13-861;
cinnamon 13-874;nutmeg 13-877;oregano 13-878;bay_leaf 13-806;curry_powder 13-876;garam_masala 13-829;garlic_powder 13-830;italian_herbs 13-884;dried_thyme 13-883;
cardamom 13-809;caraway 13-808;saffron 13-852;ground_ginger 13-832;fennel_seeds 13-827;mustard_seeds 13-839;allspice 13-801;cloves 13-816;marjoram 13-835;gravy 17-724;
olive_oil 17-038;vegetable_oil 17-686;sesame_oil 17-043;coconut_oil 17-031;rapeseed_oil 17-041;vinegar 17-339;cider_vinegar 17-339;soy_sauce 17-721;mustard 17-364;
ketchup 17-709;mayonnaise 17-654;worcestershire 17-723;hot_sauce 17-719;bbq_sauce 17-705;horseradish 17-314;tartare_sauce 17-722;salad_dressing 17-701;
lemon_juice 14-277;lime_juice 14-279;
white_wine 17-755;red_wine 17-752;rose_wine 17-754;sparkling_wine 17-757;fortified_wine 17-236;beer 17-749;cider 17-222;spirits 17-247;liqueur 17-245;
orange_juice 14-329;apple_juice 14-331;coffee 17-833;instant_coffee 17-158;tea 17-165;green_tea 17-171;herbal_tea 17-172;hot_chocolate 17-498;fruit_cordial 17-738;
smoothie 17-747;cola 17-175;lemonade 17-179;energy_drink 17-672;tonic_water 17-736;
passata 13-530;sugar_cubes 17-063;prepared_stock 17-681
'''
x,cat,out=sys.argv[1:4]
ids={l.split('\t')[1] for l in open(cat)}|{'prepared_stock'}
wb=openpyxl.load_workbook(x,read_only=True)
names={r[0]:r[1] for r in wb['1.3 Proximates'].iter_rows(min_row=4,values_only=True) if r[0]}
m={}
for e in M.replace('\n','').split(';'):
    i,c=e.split()
    assert i in ids,'unknown catalog id '+i
    assert c in names,'unknown code '+c
    assert i not in m,'duplicate '+i
    m[i]={'ref':c,'name':names[c]}
json.dump(m,open(out,'w'),indent=1,ensure_ascii=False)
print('mapped',len(m),'unmapped:',' '.join(sorted(ids-set(m))))
