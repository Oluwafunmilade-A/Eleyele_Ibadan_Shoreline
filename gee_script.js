var reservoir = roi;
//Title: Monitoring Surface Water Dynamics of Eleyele Lake/Reservoir Using Sentinel-1 SAR (2014–2026)


//Define the Eleyele Lake/Reservoir Area: manually draw a polygon in the GEE geometry editor
Map.centerObject(reservoir, 12);
Map.addLayer(reservoir, {}, 'Reservoir');
//Load Sentinel-1 Data
var s1 = ee.ImageCollection('COPERNICUS/S1_GRD')
  .filterBounds(reservoir)
  .filterDate('2017-01-01', '2025-12-31')
  .filter(ee.Filter.eq('instrumentMode', 'IW'))
  .filter(ee.Filter.listContains(
      'transmitterReceiverPolarisation', 'VV'))
  .filter(ee.Filter.listContains(
      'transmitterReceiverPolarisation', 'VH'));
     
print('Number of Images', s1.size());
//Create Monthly or Seasonal Composites 
var monthly = s1.filterDate('2024-01-01','2024-01-31')
                .median()
                .clip(reservoir);
                
Map.addLayer(monthly.select('VV'),
            {min:-25,max:0},
            'VV');

//Water Extraction Using VV
var water = monthly.select('VV').lt(-17)
  .and(monthly.select('VH').lt(-22));

Map.addLayer(water.selfMask(),
            {palette:['blue']},
            'Water');
            
//Calculate Reservoir Surface Area: Convert water pixels to area

var areaImage = water.multiply(
    ee.Image.pixelArea());

var area = areaImage.reduceRegion({
  reducer: ee.Reducer.sum(),
  geometry: reservoir,
  scale: 10,
  maxPixels: 1e13
});

var areaHa = ee.Number(area.get('VV'))
                .divide(10000);

print('Water Area (ha)', areaHa);
// Generate Time Series
var calculateArea = function(image){

  var water = image.select('VV')
                   .lt(-17)
                   .and(image.select('VH')
                   .lt(-22));

  var area = water.multiply(
      ee.Image.pixelArea())
      .reduceRegion({
          reducer: ee.Reducer.sum(),
          geometry: reservoir,
          scale: 10,
          maxPixels: 1e13
      });

  return ee.Feature(null,{
      date:image.date().format('YYYY-MM-dd'),
      area_ha:ee.Number(area.get('VV'))
               .divide(10000)
  });
};

var areaSeries = s1.map(calculateArea);

print(areaSeries);
//Plot Reservoir Area Dynamics
var chart = ui.Chart.feature.byFeature(
    areaSeries,
    'date',
    'area_ha')
    .setOptions({
      title:'Reservoir Surface Area Dynamics',
      hAxis:{title:'Date'},
      vAxis:{title:'Area (ha)'}
    });

print(chart);
//Shoreline Delineation: convert water mask to vectors:
var shoreline = water.reduceToVectors({
  geometry: reservoir,
  scale: 10,
  maxPixels: 1e13
});

Map.addLayer(shoreline,
            {color:'red'},
            'Shoreline');

Export.table.toDrive({
  collection: shoreline,
  description:'Eleyele_Shoreline_2024',
  fileFormat:'SHP'
});
//Annual Water Extent Change Detection: create yearly composites:
var years = ee.List.sequence(2017,2025);

var annualWater = ee.ImageCollection(
  years.map(function(y){

    var img = s1
      .filter(ee.Filter.calendarRange(
          y,y,'year'))
      .median();

    var water = img.select('VV')
      .lt(-17)
      .and(img.select('VH')
      .lt(-22));

    return water.set('year',y);
  })
);
//Water Persistence Mapping
//Identify areas that remain water throughout the study period:
var persistence = annualWater.sum();

Map.addLayer(persistence,
{
 min:0,
 max:9,
 palette:['white','yellow',
          'orange','red','blue']
},
'Water Persistence');

// Interpretation:

// High values = permanent water
// Low values = seasonal water


// Seasonal Analysis
// Separate wet and dry seasons:

// Wet Season
var wet = s1.filter(
  ee.Filter.calendarRange(4,10,'month'))
  .median();

// Dry Season
var dry = s1.filter(
  ee.Filter.calendarRange(11,3,'month'))
  .median();

// Compare:
var wetWater = wet.select('VV').lt(-17);
var dryWater = dry.select('VV').lt(-17);

